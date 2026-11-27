export const PY_KEYWORDS = new Set([
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
  'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal',
  'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
]);

/** First word of Ren'Py statements (anything else followed by a string is a say statement). */
export const STATEMENT_KEYWORDS = new Set([
  'label', 'menu', 'jump', 'call', 'return', 'if', 'elif', 'else', 'while', 'pass', 'show', 'scene', 'hide', 'with',
  'play', 'stop', 'queue', 'voice', 'pause', 'window', 'image', 'define', 'default', 'init', 'python', 'screen',
  'transform', 'style', 'translate', 'nvl', 'camera', 'layeredimage', 'testcase', 'rpy', 'early', 'onlayer',
]);

const PYTHON_BUILTINS = [
  'abs', 'all', 'any', 'ascii', 'bin', 'bool', 'bytearray', 'bytes', 'callable', 'chr', 'classmethod', 'compile',
  'complex', 'delattr', 'dict', 'dir', 'divmod', 'enumerate', 'eval', 'exec', 'filter', 'float', 'format', 'frozenset',
  'getattr', 'globals', 'hasattr', 'hash', 'hex', 'id', 'input', 'int', 'isinstance', 'issubclass', 'iter', 'len',
  'list', 'locals', 'map', 'max', 'min', 'next', 'object', 'oct', 'open', 'ord', 'pow', 'print', 'property', 'range',
  'repr', 'reversed', 'round', 'set', 'setattr', 'slice', 'sorted', 'staticmethod', 'str', 'sum', 'super', 'tuple',
  'type', 'vars', 'zip', 'unicode', 'basestring', 'long', 'xrange', 'Exception', 'ValueError', 'TypeError',
  'KeyError', 'IndexError', 'AttributeError', 'NameError', 'RuntimeError', 'StopIteration', 'NotImplemented',
];

const RENPY_NAMES = [
  // namespaces / objects
  'renpy', 'config', 'persistent', 'store', 'preferences', 'gui', 'style', 'build', 'layout', 'theme', 'im', 'ui',
  'achievement', 'director', 'iap', 'updater', 'bubble', 'audio', 'anim', 'layeredimage', 'save_name', 'main_menu',
  'quick_menu', 'suppress_overlay', 'mouse_visible', 'nvl_list', 'nvl_show', 'nvl_hide', 'nvl_clear', 'nvl_erase',
  'nvl_variant', 'nvl_menu', 'voice_can_replay', 'voice', 'voice_sustain', 'voice_replay', 'voice_tag', 'MultiPersistent', 'NoRollback',
  'RevertableList', 'RevertableDict', 'RevertableSet', 'RevertableObject',
  // characters
  'Character', 'DynamicCharacter', 'NVLCharacter', 'ADVCharacter', 'Speaker', 'narrator', 'name_only', 'centered',
  'vcentered', 'extend', 'adv', 'nvl', 'nvl_narrator', 'menu',
  // displayables
  'Image', 'Solid', 'Frame', 'Transform', 'Text', 'Movie', 'ImageReference', 'LiveComposite', 'Composite', 'Crop',
  'LiveCrop', 'Fixed', 'Window', 'HBox', 'VBox', 'Grid', 'Null', 'Flatten', 'AlphaMask', 'AlphaBlend',
  'ConditionSwitch', 'ShowingSwitch', 'DynamicDisplayable', 'Animation', 'Model', 'ParameterizedText', 'Placeholder',
  'Borders', 'Color', 'Matrix', 'Tile', 'LiveTile', 'Viewport', 'Drag', 'DragGroup', 'SnowBlossom', 'Particles',
  'SpriteManager', 'Sprite', 'Side', 'Button', 'ImageButton', 'TextButton', 'Input', 'Bar', 'At', 'Position', 'Motion',
  'Zoom', 'FactorZoom', 'SizeZoom', 'Revolve', 'RotoZoom', 'Live2D', 'AudioData',
  'BrightnessMatrix', 'ContrastMatrix', 'SaturationMatrix', 'TintMatrix', 'ColorizeMatrix', 'HueMatrix',
  'InvertMatrix', 'OpacityMatrix', 'SepiaMatrix', 'IdentityMatrix',
  // transitions
  'Dissolve', 'Fade', 'Pixellate', 'Move', 'MoveTransition', 'ImageDissolve', 'AlphaDissolve', 'CropMove', 'PushMove',
  'ComposeTransition', 'MultipleTransition', 'Pause', 'Swing', 'MoveFactory', 'MoveIn', 'MoveOut', 'ZoomInOut',
  'RevolveInOut', 'OldMoveTransition', 'SubTransition',
  'dissolve', 'fade', 'pixellate', 'move', 'moveinright', 'moveinleft', 'moveintop', 'moveinbottom', 'moveoutright',
  'moveoutleft', 'moveouttop', 'moveoutbottom', 'ease', 'easeinright', 'easeinleft', 'easeintop', 'easeinbottom',
  'easeoutright', 'easeoutleft', 'easeouttop', 'easeoutbottom', 'zoomin', 'zoomout', 'zoominout', 'vpunch', 'hpunch',
  'blinds', 'squares', 'wipeleft', 'wiperight', 'wipeup', 'wipedown', 'slideleft', 'slideright', 'slideup',
  'slidedown', 'slideawayleft', 'slideawayright', 'slideawayup', 'slideawaydown', 'pushright', 'pushleft', 'pushup',
  'pushdown', 'irisin', 'irisout',
  // transforms
  'left', 'right', 'center', 'truecenter', 'topleft', 'topright', 'top', 'offscreenleft', 'offscreenright', 'default',
  'reset',
  // actions
  'Jump', 'Call', 'Return', 'Show', 'Hide', 'ShowMenu', 'ShowTransient', 'ToggleScreen', 'MainMenu', 'Quit', 'Start',
  'Rollback', 'RollForward', 'RollbackToIdentifier', 'RestartStatement', 'SetVariable', 'SetField', 'SetDict',
  'SetScreenVariable', 'SetLocalVariable', 'ToggleVariable', 'ToggleField', 'ToggleDict', 'ToggleScreenVariable',
  'ToggleLocalVariable', 'IncrementVariable', 'IncrementField', 'IncrementDict', 'IncrementScreenVariable',
  'IncrementLocalVariable', 'CycleVariable', 'AddToSet', 'RemoveFromSet', 'ToggleSetMembership', 'Function', 'Play',
  'Stop', 'Queue', 'SetMixer', 'SetMute', 'ToggleMute', 'PauseAudio', 'NullAction', 'Notify', 'OpenURL',
  'OpenDirectory', 'Preference', 'FileSave', 'FileLoad', 'FileDelete', 'FileAction', 'FilePage', 'FilePageNext',
  'FilePagePrevious', 'FileTakeScreenshot', 'QuickSave', 'QuickLoad', 'Screenshot', 'Help', 'With', 'Language',
  'Confirm', 'If', 'Skip', 'Scroll', 'SelectedIf', 'SensitiveIf', 'InvertSelected', 'HideInterface', 'Replay',
  'EndReplay', 'DisableAllInputValues', 'VariableInputValue', 'FieldInputValue', 'ScreenVariableInputValue',
  'DictInputValue', 'FilePageNameInputValue', 'InputValue', 'VariableValue', 'FieldValue', 'ScreenVariableValue',
  'DictValue', 'AnimatedValue', 'StaticValue', 'XScrollValue', 'YScrollValue', 'AudioPositionValue', 'MixerValue',
  'GamepadCalibrate', 'GamepadExists', 'Tooltip', 'GetTooltip', 'MouseMove', 'CaptureFocus', 'ClearFocus',
  'GetFocusRect', 'ToggleFocus', 'ExecJS', 'Gallery', 'MusicRoom', 'QueueEvent', 'GetCharacterVolume',
  'SetCharacterVolume', 'VoiceReplay', 'PlayCharacterVoice', 'ToggleVoiceMute', 'SetVoiceMute',
];

export const BUILTIN_NAMES = new Set([...PYTHON_BUILTINS, ...RENPY_NAMES]);
