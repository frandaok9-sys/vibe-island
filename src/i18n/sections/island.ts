export type IslandText = {
  appName: string;
  focusing: (taskTitle: string) => string;
  pendingTodos: (count: number) => string;
  allTodosDone: string;
  agentSession: (provider: string, title: string) => string;
  openMusic: string;
  collapse: string;
  collapseIsland: string;
  minimizeToTray: string;
  tuckToTop: string;
  resetPosition: string;
  resetPositionLabel: string;
  /** The settings button while its red dot leads to the community group in About. */
  settingsWithNews: string;
  editor: string;
  todoList: string;
  todoListWithUpdate: string;
  music: string;
  clipboardHistory: string;
  shelf: string;
  /** Short page names in the tips above the header dots. */
  pageNames: { todo: string; music: string; clipboard: string; shelf: string; translation: string; battery: string; offWorkCountdown: string; history: string };
  agentPage: string;
  /** The collapsed island's accessible name while it shows the lyric line. */
  collapsedLyricsLabel: string;
  calendar: string;
  shelfCount: (count: number) => string;
  /** Vibe Island fork: the Dots focus round counted down in the collapsed bar (CollapsedFocus.tsx). */
  focusTimer: (title: string, rest: boolean) => string;
  /** Vibe Island fork: the same round while it is paused. */
  focusPaused: (title: string) => string;
  /** Vibe Island fork: a Dot at work, or waiting for the owner, in the collapsed bar (CollapsedDots.tsx). */
  dotWorking: (title: string, waiting: boolean) => string;
  /** Vibe Island fork: answers a Dots notice in the ask window (NotificationHistoryPanel.tsx). */
  dotReply: string;
  layoutEditor: string;
  /** Vibe Island fork: what an app that just started capturing uses (IslandLights.tsx). */
  privacyMicrophone: string;
  privacyCamera: string;
  privacyScreen: string;
  microphoneInUse: (app: string) => string;
  cameraInUse: (app: string) => string;
  screenInUse: (app: string) => string;
  /** Vibe Island fork: the pocket under the island that keeps a dragged window (WindowPocket.tsx). */
  windowPocketHint: string;
  windowPocketDrop: string;
  windowPocketFull: (count: number) => string;
  windowPocketParked: string;
  bringBackWindow: (title: string) => string;
};

export const zhCN: IslandText = {
  appName: "Vibe Island",
  focusing: (taskTitle) => `正在专注：${taskTitle}`,
  pendingTodos: (count) => `剩余${count}个待办`,
  allTodosDone: "所有待办都已完成",
  agentSession: (provider, title) => `${provider} 正在处理：${title}`,
  openMusic: "打开音乐控制",
  collapse: "收起",
  collapseIsland: "收起岛屿",
  minimizeToTray: "最小化到托盘",
  tuckToTop: "收起到屏幕顶部",
  resetPosition: "复位",
  resetPositionLabel: "回到主屏顶部居中",
  settingsWithNews: "设置（关于里有新内容）",
  editor: "岛屿编辑",
  todoList: "任务清单",
  todoListWithUpdate: "任务清单（有新版本）",
  music: "Music",
  clipboardHistory: "剪贴板历史",
  shelf: "文件中转",
  pageNames: { todo: "待办", music: "音乐", clipboard: "剪贴板", shelf: "文件中转", translation: "翻译", battery: "笔记本电池", offWorkCountdown: "下班倒计时", history: "通知历史" },
  agentPage: "AI Agent",
  collapsedLyricsLabel: "歌词",
  calendar: "日历",
  shelfCount: (count) => `文件中转里有 ${count} 个文件`,
  focusTimer: (title, rest) => `${rest ? "休息" : "专注"}：${title}`,
  focusPaused: (title) => `已暂停：${title}`,
  dotWorking: (title, waiting) => `${waiting ? "等待你审阅" : "正在处理"}：${title}`,
  dotReply: "回复 Dots",
  layoutEditor: "布局编辑",
  privacyMicrophone: "麦克风",
  privacyCamera: "摄像头",
  microphoneInUse: (app) => `${app} 正在使用麦克风`,
  cameraInUse: (app) => `${app} 正在使用摄像头`,
  privacyScreen: "屏幕",
  screenInUse: (app) => `${app} 正在共享屏幕`,
  windowPocketHint: "收进灵动岛",
  windowPocketDrop: "松手即可收起",
  windowPocketFull: (count) => `灵动岛已收起 ${count} 个窗口`,
  windowPocketParked: "已收进灵动岛",
  bringBackWindow: (title) => `还原：${title}`,
};

export const en: IslandText = {
  appName: "Vibe Island",
  focusing: (taskTitle) => `Focusing: ${taskTitle}`,
  pendingTodos: (count) => (count === 1 ? "1 todo left" : `${count} todos left`),
  allTodosDone: "All todos complete",
  agentSession: (provider, title) => `${provider} is working on: ${title}`,
  openMusic: "Open music controls",
  collapse: "Collapse",
  collapseIsland: "Collapse island",
  minimizeToTray: "Minimize to tray",
  tuckToTop: "Tuck to top edge",
  resetPosition: "Reset",
  resetPositionLabel: "Reset island to the top center of the primary screen",
  settingsWithNews: "Settings (something new in About)",
  editor: "Island editor",
  todoList: "Tasks",
  todoListWithUpdate: "Tasks (update available)",
  music: "Music",
  clipboardHistory: "Clipboard history",
  shelf: "File shelf",
  pageNames: { todo: "Todo", music: "Music", clipboard: "Clipboard", shelf: "File shelf", translation: "Translate", battery: "Laptop battery", offWorkCountdown: "Countdown", history: "Notifications" },
  agentPage: "AI Agent",
  collapsedLyricsLabel: "Lyrics",
  calendar: "Calendar",
  shelfCount: (count) => (count === 1 ? "1 file on the shelf" : `${count} files on the shelf`),
  focusTimer: (title, rest) => `${rest ? "Break" : "Focus"}: ${title}`,
  focusPaused: (title) => `Paused: ${title}`,
  dotWorking: (title, waiting) => `${waiting ? "Waiting for your review" : "Working"}: ${title}`,
  dotReply: "Reply to Dots",
  layoutEditor: "Layout editor",
  privacyMicrophone: "microphone",
  privacyCamera: "camera",
  microphoneInUse: (app) => `${app} is using the microphone`,
  cameraInUse: (app) => `${app} is using the camera`,
  privacyScreen: "screen",
  screenInUse: (app) => `${app} is capturing the screen`,
  windowPocketHint: "Keep it in the island",
  windowPocketDrop: "Let go to keep it",
  windowPocketFull: (count) => `The island already holds ${count} windows`,
  windowPocketParked: "Kept in the island",
  bringBackWindow: (title) => `Bring back: ${title}`,
};
