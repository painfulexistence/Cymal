/**
 * The playground's own words, in English: the source the translations are typed against (`Translation`). Keys
 * are grouped by where the words are shown. `{{name}}` is filled in.
 */
export const CYMAL_EN = {
  /** The top bar. */
  topBar: {
    backHome: 'Back to Landing Page',
    track: 'Track',
    visual: 'Visual',
    /** The visual preset that shows no visual. */
    visualOff: 'Off',
    starters: 'Starters',
    file: 'File',
    github: 'View source on GitHub',
    disconnectAgent: 'Click to disconnect agent',
    backToTutorial: 'Back to the tutorial',
    tutorial: 'Tutorial',
    randomStarter: 'Random starter',
  },
  /** The editor panel's header and footer. */
  panel: {
    playOffWhileExport: 'Play is off while an export runs',
    tutorialMode: 'TUTORIAL MODE',
    back: 'Back',
    viewCode: 'View code',
    open: 'Open',
    openTitle: 'Open a song (.json)',
    save: 'Save',
    saveTitle: 'Save as a .json file ({{shortcut}})',
    update: 'Update',
    updateTitle: 'Update ({{shortcut}})',
    export: 'Export',
    cancel: 'Cancel',
    cancelExport: 'Cancel export',
    letsCode: "Let's Code",
    viewCodeFirst: 'View the code first',
    changeOptionFirst: 'Try changing at least one option first',
  },
  /** The toast that says how to hide the UI. */
  hint: {
    toggleUiTouch: 'Double tap to toggle UI',
    toggleUiDesktop: 'Double click or Esc to toggle UI',
  },
  /** The Export drawer's choices. */
  export: {
    linkLabel: 'Sharable URL',
    linkDetail: 'a link that opens this song: the code is in the link itself',
    musicLabel: 'Music Only',
    musicDetail: '.wav, the music rendered offline',
    videoLabel: 'Full Audiovisual',
    videoDetail: '.mp4, the stage at {{size}} with the music',
    /** videoExport.ts */
    renderingVideo: 'Rendering video: frame {{frame}} of {{total}} ({{percent}}%) · {{at}} / {{length}}',
    encodingAndMuxing: 'Encoding audio and muxing MP4 in browser...',
    muxing: 'Muxing MP4 in browser...',
  },
  /** Short messages after something is done. */
  status: {
    recovered: 'Unsaved changes recovered',
    updated: 'Updated',
    saved: 'Saved {{file}}',
    downloaded: 'Downloaded {{file}}',
    linkCopied: 'Link copied ({{length}} characters)',
    openedFromLink: 'Opened from a link. It is kept in this browser once you edit or save it.',
    exportCancelled: 'Export cancelled',
    exportedWav: 'Exported WAV',
    exportedMp4: 'Exported MP4 ({{mb}} MB)',
    /** A tutorial option picked: `Drums: Boom Bap → Trap`. */
    picked: '{{voice}}: {{was}} → {{now}}',
    pickedTempo: ' · {{before}} → {{after}} BPM',
    tutorialFinished: 'Tutorial finished: the code is yours to edit',
    agentDisconnected: 'Agent disconnected',
    agentUpdated: 'Updated by agent (⌘Z to undo)',
  },
  /** Cymal's own dialogs. */
  dialogs: {
    /** A song's name when it has none (a file name too). */
    defaultSongName: 'song',
    save: {
      titleFile: 'Save “{{name}}”',
      titleNew: 'Save as a file',
      messageFile: 'Saved as a .json file. Keep the name, or give your song a new one.',
      messageNew: 'Starters stay as they are: your version is saved as a .json file of its own.',
      placeholder: 'Name',
    },
    discard: {
      title: 'Discard unsaved changes?',
      messageOpen: 'You have unsaved changes to {{name}}. Discard them and open {{what}}?',
      messageTutorial: 'You have unsaved changes to {{name}}. Discard them and go back to the tutorial?',
      thisFile: 'this file',
      anotherTrack: 'another track',
      /** A song's name, quoted. */
      quoted: '“{{name}}”',
      confirm: 'Discard',
    },
    removeLegacy: {
      title: 'Remove from this browser?',
      messageOne: "The song an earlier Cymal saved in this browser will be removed. Songs you saved as files are not touched. This can't be undone.",
      messageMany: "The {{count}} songs an earlier Cymal saved in this browser will be removed. Songs you saved as files are not touched. This can't be undone.",
      confirm: 'Remove',
    },
    tooLong: {
      title: 'Too long for a link',
      message: 'This song would make a link of {{length}} characters, and hardly anything carries one that long whole.\nSave it as a .json file and send the file.',
      confirm: 'Save as a file',
    },
    long: {
      title: 'This link is long',
      message: '{{length}} characters. Chat apps and social sites often cut a link this long, or do not make it one to tap.\nA saved .json file always arrives whole.',
      confirm: 'Copy link',
    },
    copyLink: {
      title: 'Copy this link',
      message: '{{length}} characters.',
    },
    openLink: {
      title: 'Open “{{name}}” from this link?',
      message: 'A link carries its song as code ({{lines}} lines, below), and the code runs in your browser once the song is open. Open it if you trust where the link came from.',
      confirm: 'Open song',
    },
    agent: {
      title: 'Connect local agent?',
      message: 'A local agent on 127.0.0.1:{{port}} wants to edit and run code in this tab. Connect only if you started it yourself. You can Undo any change (⌘Z / Ctrl+Z) or disconnect at any time.',
      confirm: 'Connect',
    },
  },
  /** The songs an earlier Cymal kept in the browser. */
  legacy: {
    ariaLabel: 'Songs saved in this browser',
    title: 'Save your songs as files',
    body: 'Cymal now saves songs as <code>.json</code> files you keep. These were saved in this browser, which can clear them: save each one you want to keep.',
    withUnsaved: ' (with unsaved changes)',
    saved: 'Saved',
    saveJson: 'Save .json',
    remove: 'Remove from this browser',
    later: 'Later',
  },
  /** Errors shown in the panel. */
  errors: {
    saveFailed: 'Save failed: {{message}}',
    fixSyntax: 'Fix syntax before saving: {{message}}',
    openFailed: 'Open failed: {{message}}',
    linkFailed: 'Could not make a link: {{message}}',
    /** songFiles.ts */
    cannotPickSave: 'This browser cannot pick a file to save to',
    cannotPickOpen: 'This browser cannot pick a file to open',
    /** The file type in the browser's file picker. */
    pickerSong: 'Song',
    /** shareLink.ts */
    linkNewer: 'This link was made by a newer Cymal.',
    linkDamaged: 'This link is damaged: part of it is missing or changed.',
    linkTooLong: 'This link is too long to be a song.',
    linkTooBig: 'This link unpacks to more than a song could be.',
    linkNotSong: 'This link does not hold a song: {{error}}',
    sharedSong: 'Shared song',
  },
} as const;
