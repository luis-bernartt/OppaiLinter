import * as vscode from 'vscode';
import { GameAssets, gameRootOf, MEDIA_GLOB, scanGameFolder } from './assets';
import { Diag, Severity } from './diagnostics';
import { msg, setLocale } from './i18n';
import { parse, Parsed } from './parse';
import { ProjectIndex } from './projectIndex';
import { lintParsed, LintOptions } from './rules';

const SEVERITY: Record<Severity, vscode.DiagnosticSeverity> = {
  error: vscode.DiagnosticSeverity.Error,
  warning: vscode.DiagnosticSeverity.Warning,
  information: vscode.DiagnosticSeverity.Information,
  hint: vscode.DiagnosticSeverity.Hint,
};
const SOURCE = 'OppaiLinter';

export function activate(context: vscode.ExtensionContext): void {
  setLocale(vscode.env.language);
  /** Last lint results per file, to find the suggested replacement for a quick fix. */
  const lastDiags = new Map<string, Diag[]>();
  const fixFor = (uri: vscode.Uri, d: vscode.Diagnostic) => lastDiags.get(uri.toString())?.find(x =>
    x.fix && x.rule === d.code && x.line === d.range.start.line && x.col === d.range.start.character)?.fix;
  const collection = vscode.languages.createDiagnosticCollection('oppai-linter');
  const index = new ProjectIndex();
  const files = new Map<string, { uri: vscode.Uri; parsed: Parsed }>();
  const timers = new Map<string, NodeJS.Timeout>();
  let lintAllTimer: NodeJS.Timeout | undefined;
  /** game folder (fsPath) -> its media files; a pending promise while scanning */
  const assetsByRoot = new Map<string, GameAssets | Promise<GameAssets>>();

  const cfg = () => vscode.workspace.getConfiguration('oppaiLinter');
  const assetsFor = (uri: vscode.Uri): GameAssets | undefined => {
    if (uri.scheme !== 'file' || !cfg().get('checkAssets', true)) return undefined;
    const root = gameRootOf(uri.fsPath);
    if (!root) return undefined;
    const a = assetsByRoot.get(root);
    if (a === undefined) {
      const p = scanGameFolder(root).then(res => { assetsByRoot.set(root, res); scheduleLintAll(); return res; });
      assetsByRoot.set(root, p);
      return undefined;
    }
    return a instanceof GameAssets ? a : undefined;
  };
  const options = (uri: vscode.Uri): LintOptions => ({
    assets: assetsFor(uri),
    knownNames: cfg().get<string[]>('knownNames', []),
    knownStatements: cfg().get<string[]>('knownStatements', []),
    rules: cfg().get<Record<string, string>>('rules', {}),
    displayFile: id => vscode.workspace.asRelativePath(vscode.Uri.parse(id)),
  });

  const isRpy = (uri: vscode.Uri) =>
    ['file', 'untitled', 'vscode-vfs', 'vscode-remote'].includes(uri.scheme) && uri.path.toLowerCase().endsWith('.rpy');
  const isOpen = (key: string) => vscode.workspace.textDocuments.some(d => d.uri.toString() === key);

  const toVscode = (d: Diag): vscode.Diagnostic => {
    const v = new vscode.Diagnostic(new vscode.Range(d.line, d.col, d.endLine, d.endCol), d.message, SEVERITY[d.severity]);
    v.source = SOURCE;
    v.code = d.rule;
    if (d.rule === 'unreachable-code') v.tags = [vscode.DiagnosticTag.Unnecessary];
    return v;
  };

  /** Parses a file and updates the index. Returns true if project-wide symbols changed. */
  const ingest = (uri: vscode.Uri, text: string): boolean => {
    const key = uri.toString();
    const parsed = parse(text);
    files.set(key, { uri, parsed });
    return index.set(key, parsed.symbols);
  };

  const lintOne = (key: string) => {
    const entry = files.get(key);
    if (!entry) return;
    if (!cfg().get('enable', true) || (!cfg().get('lintWorkspace', true) && !isOpen(key))) {
      collection.delete(entry.uri);
      lastDiags.delete(key);
      return;
    }
    const ds = lintParsed(entry.parsed, key, index, options(entry.uri));
    lastDiags.set(key, ds);
    collection.set(entry.uri, ds.map(toVscode));
  };

  const lintAll = () => { for (const key of files.keys()) lintOne(key); };
  const scheduleLintAll = () => {
    if (lintAllTimer) clearTimeout(lintAllTimer);
    lintAllTimer = setTimeout(lintAll, 400);
  };
  const update = (uri: vscode.Uri, text: string) => {
    const changed = ingest(uri, text);
    lintOne(uri.toString());
    if (changed) scheduleLintAll();
  };

  const readText = async (uri: vscode.Uri) => {
    const bytes = await vscode.workspace.fs.readFile(uri);
    return new TextDecoder('utf-8').decode(bytes).replace(/^﻿/, '');
  };

  const indexWorkspace = async (): Promise<number> => {
    files.clear();
    lastDiags.clear();
    index.clear();
    collection.clear();
    assetsByRoot.clear();
    const exclude = cfg().get<string>('exclude') || undefined;
    const uris = await vscode.workspace.findFiles('**/*.rpy', exclude);
    const open = new Map(vscode.workspace.textDocuments.map(d => [d.uri.toString(), d]));
    for (const uri of uris) {
      const doc = open.get(uri.toString());
      try {
        ingest(uri, doc ? doc.getText() : await readText(uri));
      } catch {
        // unreadable file: skip
      }
    }
    for (const doc of vscode.workspace.textDocuments) {
      if (isRpy(doc.uri) && !files.has(doc.uri.toString())) ingest(doc.uri, doc.getText());
    }
    lintAll();
    return files.size;
  };

  const onDiskChange = async (uri: vscode.Uri) => {
    if (isOpen(uri.toString())) return; // editor events already cover it
    try {
      update(uri, await readText(uri));
    } catch {
      // deleted in the meantime
    }
  };

  const watcher = vscode.workspace.createFileSystemWatcher('**/*.rpy');
  const mediaWatcher = vscode.workspace.createFileSystemWatcher(MEDIA_GLOB);
  const onMedia = (added: boolean) => (uri: vscode.Uri) => {
    const root = gameRootOf(uri.fsPath);
    const a = root ? assetsByRoot.get(root) : undefined;
    if (!root || !(a instanceof GameAssets)) return;
    const rel = uri.fsPath.slice(root.length + 1);
    if (added) a.add(rel); else a.remove(rel);
    scheduleLintAll();
  };

  context.subscriptions.push(
    collection,
    watcher,
    mediaWatcher,
    mediaWatcher.onDidCreate(onMedia(true)),
    mediaWatcher.onDidDelete(onMedia(false)),
    vscode.workspace.onDidChangeTextDocument(e => {
      if (!isRpy(e.document.uri)) return;
      const key = e.document.uri.toString();
      clearTimeout(timers.get(key));
      timers.set(key, setTimeout(() => {
        timers.delete(key);
        update(e.document.uri, e.document.getText());
      }, 250));
    }),
    vscode.workspace.onDidOpenTextDocument(doc => { if (isRpy(doc.uri)) update(doc.uri, doc.getText()); }),
    vscode.workspace.onDidCloseTextDocument(doc => {
      if (!isRpy(doc.uri)) return;
      const key = doc.uri.toString();
      if (doc.uri.scheme === 'untitled') {
        files.delete(key);
        if (index.delete(key)) scheduleLintAll();
        collection.delete(doc.uri);
      } else if (!cfg().get('lintWorkspace', true)) {
        collection.delete(doc.uri);
      }
    }),
    watcher.onDidCreate(onDiskChange),
    watcher.onDidChange(onDiskChange),
    watcher.onDidDelete(uri => {
      const key = uri.toString();
      files.delete(key);
      lastDiags.delete(key);
      collection.delete(uri);
      if (index.delete(key)) scheduleLintAll();
    }),
    vscode.workspace.onDidChangeConfiguration(e => {
      if (e.affectsConfiguration('oppaiLinter.exclude')) void indexWorkspace();
      else if (e.affectsConfiguration('oppaiLinter')) lintAll();
    }),
    vscode.commands.registerCommand('oppaiLinter.lintWorkspace', async () => {
      const count = await indexWorkspace();
      const all = vscode.languages.getDiagnostics().flatMap(([, ds]) => ds.filter(d => d.source === SOURCE));
      const errors = all.filter(d => d.severity === vscode.DiagnosticSeverity.Error).length;
      vscode.window.showInformationMessage(msg('workspaceSummary', count, errors, all.length - errors));
      if (all.length) void vscode.commands.executeCommand('workbench.actions.view.problems');
    }),
    vscode.languages.registerCodeActionsProvider(
      [{ pattern: '**/*.rpy' }, { language: 'renpy' }],
      {
        provideCodeActions(document, _range, ctx) {
          const actions: vscode.CodeAction[] = [];
          for (const d of ctx.diagnostics) {
            if (d.source !== SOURCE) continue;
            const f = fixFor(document.uri, d);
            if (f && document.getText(d.range) === f.from) {
              const fix = new vscode.CodeAction(msg('fixReplace', f.to), vscode.CodeActionKind.QuickFix);
              fix.edit = new vscode.WorkspaceEdit();
              fix.edit.replace(document.uri, d.range, f.to);
              fix.diagnostics = [d];
              fix.isPreferred = true;
              actions.push(fix);
            }
            const line = document.lineAt(d.range.start.line);
            if (!/oppai(?:-lint)?\s*:\s*ignore/i.test(line.text)) {
              const ignore = new vscode.CodeAction(msg('fixIgnore', String(d.code)), vscode.CodeActionKind.QuickFix);
              ignore.edit = new vscode.WorkspaceEdit();
              ignore.edit.insert(document.uri, line.range.end, `  # oppai: ignore ${d.code}`);
              ignore.diagnostics = [d];
              actions.push(ignore);
            }
          }
          return actions;
        },
      },
      { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] },
    ),
  );

  void indexWorkspace();
}

export function deactivate(): void {}
