// Vibe Island fork: the Spotify connection (src/features/media/spotify): the heart and the
// devices on the music page, and the section in Settings → Music.

export type SpotifyErrorCode =
  | "notConnected" | "invalidClient" | "busy" | "portBusy" | "browser" | "timeout" | "cancelled"
  | "denied" | "reauthorize" | "forbidden" | "noDevice" | "rateLimited" | "credentials" | "network";

export type SpotifyText = {
  like: string;
  unlike: string;
  /** The devices in the play-mode menu, under this heading. */
  playOn: string;
  devicesLoading: string;
  devicesEmpty: string;
  /** After a device Spotify will not take commands for. */
  restricted: string;
  settings: {
    clientId: string;
    clientIdHint: string;
    clientIdPlaceholder: string;
    connect: string;
    reconnect: string;
    waiting: string;
    cancel: string;
    account: string;
    connectedAs: (account: string | null) => string;
    notConnected: string;
    disconnect: string;
    dashboard: string;
    steps: (redirectUri: string) => string;
  };
  errors: Record<SpotifyErrorCode, string>;
};

export const zhCN: SpotifyText = {
  like: "添加到已点赞的歌曲",
  unlike: "从已点赞的歌曲中移除",
  playOn: "播放设备",
  devicesLoading: "正在查找设备…",
  devicesEmpty: "没有可用设备，请先在设备上打开 Spotify",
  restricted: "不接受控制",
  settings: {
    clientId: "Spotify 应用的 Client ID",
    clientIdHint: "只需要 Client ID，不需要密钥。保存在 Windows 凭据管理器中。",
    clientIdPlaceholder: "32 个字符",
    connect: "连接",
    reconnect: "重新连接",
    waiting: "等待浏览器…",
    cancel: "取消",
    account: "账号",
    connectedAs: (account) => (account ? `已连接：${account}` : "已连接"),
    notConnected: "未连接。连接后，音乐页会显示红心按钮，播放模式菜单里可以切换播放设备。",
    disconnect: "断开连接",
    dashboard: "Spotify 开发者控制台",
    steps: (uri) => `1. 打开 Spotify 开发者控制台并创建应用。2. 在 Redirect URIs 中准确填写 ${uri}，并勾选 Web API。3. 把应用的 Client ID 粘贴到这里，点“连接”。需要 Spotify Premium；只有在应用的 User Management 中添加的账号才能使用（你自己的账号已包含）。`,
  },
  errors: {
    notConnected: "Spotify 未连接。",
    invalidClient: "Client ID 无效：它是应用页面上的 32 个字符。",
    busy: "已经有一个连接在等待浏览器。",
    portBusy: "端口 47325 被其他程序占用，关闭它后重试。",
    browser: "无法打开浏览器。",
    timeout: "3 分钟内浏览器没有返回，请重试。",
    cancelled: "已取消连接。",
    denied: "没有在 Spotify 中授权。",
    reauthorize: "Spotify 要求重新授权，请点“连接”。",
    forbidden: "Spotify 拒绝了请求：需要 Premium，且账号要在应用的 User Management 中。",
    noDevice: "该设备已不可用。",
    rateLimited: "请求过于频繁，请稍候。",
    credentials: "无法使用 Windows 凭据管理器。",
    network: "无法连接 Spotify，请检查网络。",
  },
};

export const en: SpotifyText = {
  like: "Add to Liked Songs",
  unlike: "Remove from Liked Songs",
  playOn: "Play on",
  devicesLoading: "Looking for devices…",
  devicesEmpty: "No devices. Open Spotify on one first.",
  restricted: "doesn't take control",
  settings: {
    clientId: "Client ID of your Spotify app",
    clientIdHint: "Only the Client ID; no secret is needed. Kept in the Windows Credential Manager.",
    clientIdPlaceholder: "32 characters",
    connect: "Connect",
    reconnect: "Connect again",
    waiting: "Waiting for the browser…",
    cancel: "Cancel",
    account: "Account",
    connectedAs: (account) => (account ? `Connected: ${account}` : "Connected"),
    notConnected: "Not connected. Once connected, the music page shows a heart, and the play-mode menu can move playback to another device.",
    disconnect: "Disconnect",
    dashboard: "Spotify developer dashboard",
    steps: (uri) => `1. Open the Spotify developer dashboard and create an app. 2. Under Redirect URIs add exactly ${uri} and tick Web API. 3. Paste the app's Client ID here and choose Connect. Spotify Premium is required, and only accounts added under the app's User Management can use it (yours already is).`,
  },
  errors: {
    notConnected: "Spotify is not connected.",
    invalidClient: "That Client ID is not valid: it is the 32 characters on the app's page.",
    busy: "A connection is already waiting for the browser.",
    portBusy: "Port 47325 is taken by another program. Close it and retry.",
    browser: "The browser could not be opened.",
    timeout: "The browser did not come back within 3 minutes. Retry.",
    cancelled: "Connection cancelled.",
    denied: "Access was not allowed in Spotify.",
    reauthorize: "Spotify asks to allow the app again. Choose Connect.",
    forbidden: "Spotify refused: it needs Premium, and the account listed in the app's User Management.",
    noDevice: "That device is no longer available.",
    rateLimited: "Too many requests to Spotify. Wait a moment.",
    credentials: "The Windows Credential Manager could not be used.",
    network: "Could not reach Spotify. Check your connection.",
  },
};

export const es: SpotifyText = {
  like: "Guardar en Tus me gusta",
  unlike: "Quitar de Tus me gusta",
  playOn: "Reproducir en",
  devicesLoading: "Buscando dispositivos…",
  devicesEmpty: "No hay dispositivos. Abre Spotify en uno primero.",
  restricted: "no acepta control",
  settings: {
    clientId: "Client ID de tu app de Spotify",
    clientIdHint: "Solo el Client ID: no hace falta el secreto. Se guarda en el administrador de credenciales de Windows.",
    clientIdPlaceholder: "32 caracteres",
    connect: "Conectar",
    reconnect: "Volver a conectar",
    waiting: "Esperando al navegador…",
    cancel: "Cancelar",
    account: "Cuenta",
    connectedAs: (account) => (account ? `Conectada: ${account}` : "Conectada"),
    notConnected: "Sin conectar. Una vez conectada, la página de música muestra un corazón y el menú del modo de reproducción permite pasar la música a otro dispositivo.",
    disconnect: "Desconectar",
    dashboard: "Panel de desarrolladores de Spotify",
    steps: (uri) => `1. Abre el panel de desarrolladores de Spotify y crea una app. 2. En Redirect URIs agrega exactamente ${uri} y marca Web API. 3. Pega aquí el Client ID de la app y pulsa Conectar. Requiere Spotify Premium, y solo pueden usarla las cuentas agregadas en User Management de la app (la tuya ya lo está).`,
  },
  errors: {
    notConnected: "Spotify no está conectado.",
    invalidClient: "Ese Client ID no es válido: son los 32 caracteres de la página de la app.",
    busy: "Ya hay una conexión esperando al navegador.",
    portBusy: "Otro programa usa el puerto 47325. Ciérralo y vuelve a intentarlo.",
    browser: "No se pudo abrir el navegador.",
    timeout: "El navegador no respondió en 3 minutos. Vuelve a intentarlo.",
    cancelled: "Conexión cancelada.",
    denied: "No se dio permiso en Spotify.",
    reauthorize: "Spotify pide volver a autorizar la app. Pulsa Conectar.",
    forbidden: "Spotify lo rechazó: hace falta Premium y que la cuenta esté en User Management de la app.",
    noDevice: "Ese dispositivo ya no está disponible.",
    rateLimited: "Demasiadas solicitudes a Spotify. Espera un momento.",
    credentials: "No se pudo usar el administrador de credenciales de Windows.",
    network: "No se pudo conectar con Spotify. Revisa la conexión.",
  },
};

export const ja: SpotifyText = {
  like: "お気に入りの曲に追加",
  unlike: "お気に入りの曲から削除",
  playOn: "再生デバイス",
  devicesLoading: "デバイスを検索中…",
  devicesEmpty: "デバイスがありません。先にどこかで Spotify を開いてください。",
  restricted: "操作不可",
  settings: {
    clientId: "Spotify アプリの Client ID",
    clientIdHint: "Client ID だけで、シークレットは不要です。Windows 資格情報マネージャーに保存されます。",
    clientIdPlaceholder: "32 文字",
    connect: "接続",
    reconnect: "再接続",
    waiting: "ブラウザーを待っています…",
    cancel: "キャンセル",
    account: "アカウント",
    connectedAs: (account) => (account ? `接続済み：${account}` : "接続済み"),
    notConnected: "未接続です。接続すると、音楽ページにハートが表示され、再生モードのメニューから別のデバイスに再生を移せます。",
    disconnect: "接続を解除",
    dashboard: "Spotify 開発者ダッシュボード",
    steps: (uri) => `1. Spotify 開発者ダッシュボードを開き、アプリを作成します。2. Redirect URIs に ${uri} を正確に追加し、Web API にチェックを入れます。3. アプリの Client ID をここに貼り付けて「接続」を押します。Spotify Premium が必要で、アプリの User Management に追加したアカウントだけが使えます（自分のアカウントは追加済みです）。`,
  },
  errors: {
    notConnected: "Spotify に接続されていません。",
    invalidClient: "Client ID が正しくありません。アプリのページにある 32 文字です。",
    busy: "別の接続がブラウザーを待っています。",
    portBusy: "ポート 47325 が他のプログラムに使われています。閉じてから再試行してください。",
    browser: "ブラウザーを開けませんでした。",
    timeout: "3 分以内にブラウザーから応答がありませんでした。再試行してください。",
    cancelled: "接続をキャンセルしました。",
    denied: "Spotify で許可されませんでした。",
    reauthorize: "Spotify がアプリの再許可を求めています。「接続」を押してください。",
    forbidden: "Spotify に拒否されました。Premium と、アプリの User Management へのアカウント登録が必要です。",
    noDevice: "そのデバイスは使用できなくなりました。",
    rateLimited: "Spotify へのリクエストが多すぎます。少し待ってください。",
    credentials: "Windows 資格情報マネージャーを使用できませんでした。",
    network: "Spotify に接続できませんでした。ネットワークを確認してください。",
  },
};

export const ko: SpotifyText = {
  like: "좋아요 표시한 곡에 추가",
  unlike: "좋아요 표시한 곡에서 삭제",
  playOn: "재생 기기",
  devicesLoading: "기기를 찾는 중…",
  devicesEmpty: "기기가 없습니다. 먼저 기기에서 Spotify를 여세요.",
  restricted: "제어 불가",
  settings: {
    clientId: "Spotify 앱의 Client ID",
    clientIdHint: "Client ID만 있으면 되고 시크릿은 필요 없습니다. Windows 자격 증명 관리자에 저장됩니다.",
    clientIdPlaceholder: "32자",
    connect: "연결",
    reconnect: "다시 연결",
    waiting: "브라우저를 기다리는 중…",
    cancel: "취소",
    account: "계정",
    connectedAs: (account) => (account ? `연결됨: ${account}` : "연결됨"),
    notConnected: "연결되지 않았습니다. 연결하면 음악 페이지에 하트가 표시되고, 재생 모드 메뉴에서 다른 기기로 재생을 옮길 수 있습니다.",
    disconnect: "연결 해제",
    dashboard: "Spotify 개발자 대시보드",
    steps: (uri) => `1. Spotify 개발자 대시보드를 열고 앱을 만듭니다. 2. Redirect URIs에 ${uri}를 정확히 추가하고 Web API를 선택합니다. 3. 앱의 Client ID를 여기에 붙여 넣고 '연결'을 누릅니다. Spotify Premium이 필요하며, 앱의 User Management에 추가된 계정만 사용할 수 있습니다(본인 계정은 이미 포함됨).`,
  },
  errors: {
    notConnected: "Spotify가 연결되지 않았습니다.",
    invalidClient: "Client ID가 올바르지 않습니다. 앱 페이지에 있는 32자입니다.",
    busy: "이미 다른 연결이 브라우저를 기다리고 있습니다.",
    portBusy: "다른 프로그램이 포트 47325를 사용 중입니다. 닫은 뒤 다시 시도하세요.",
    browser: "브라우저를 열 수 없습니다.",
    timeout: "3분 안에 브라우저에서 응답이 없었습니다. 다시 시도하세요.",
    cancelled: "연결을 취소했습니다.",
    denied: "Spotify에서 허용하지 않았습니다.",
    reauthorize: "Spotify가 앱을 다시 허용해 달라고 합니다. '연결'을 누르세요.",
    forbidden: "Spotify가 거부했습니다. Premium이 필요하며 계정이 앱의 User Management에 있어야 합니다.",
    noDevice: "해당 기기를 더 이상 사용할 수 없습니다.",
    rateLimited: "Spotify 요청이 너무 많습니다. 잠시 기다리세요.",
    credentials: "Windows 자격 증명 관리자를 사용할 수 없습니다.",
    network: "Spotify에 연결할 수 없습니다. 네트워크를 확인하세요.",
  },
};

