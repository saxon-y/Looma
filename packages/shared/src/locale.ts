import {
  SUPPORTED_LOCALES,
  type AppLocale,
} from './locale-registry.js';

export {
  DEFAULT_LOCALE,
  LOCALE_REGISTRY,
  LOCALE_STORAGE_KEY,
  SUPPORTED_LOCALES,
  isAppLocale,
  localeNativeName,
  resolveLocale,
  type AppLocale,
} from './locale-registry.js';

const SYSTEM_STRINGS = {
  'zh-CN': {
    untitledDoc: '未命名流程图',
    demoDocTitle: '用户注册与验证流程',
    demoWelcomeTitle: '用户注册与审核流程图（示例）',
    demoWelcomeComment: '老用户误点注册时，建议保留已填手机号并直接带入登录页。',
    copySuffix: '（副本）',
    autoSnapshot: '自动快照',
    restoreBackup: '恢复前自动备份',
    systemAutoSave: '系统自动保存',
    collaborator: '协作成员',
    docOwner: '文档所有者',
    guest: '访客',
    defaultUser: '用户',
    aiDocTitle: 'AI 还原流程图',
    nextStep: '下一步骤',
    sketchEmpty: '未识别到有效的流程图节点',
    otpSubject: 'Looma 登录验证码',
  },
  en: {
    untitledDoc: 'Untitled flowchart',
    demoDocTitle: 'User registration and verification flow',
    demoWelcomeTitle: 'User registration and review flowchart (sample)',
    demoWelcomeComment:
      'If an existing user opens registration by mistake, keep the phone number and take them to login.',
    copySuffix: ' (copy)',
    autoSnapshot: 'Auto snapshot',
    restoreBackup: 'Backup before restore',
    systemAutoSave: 'Saved automatically',
    collaborator: 'Collaborator',
    docOwner: 'Document owner',
    guest: 'Guest',
    defaultUser: 'User',
    aiDocTitle: 'AI reconstructed flowchart',
    nextStep: 'Next step',
    sketchEmpty: 'No flowchart nodes were recognized',
    otpSubject: 'Looma sign-in code',
  },
  ja: {
    untitledDoc: '無題のフローチャート',
    demoDocTitle: 'ユーザー登録と認証フロー',
    demoWelcomeTitle: 'ユーザー登録と審査フローチャート（サンプル）',
    demoWelcomeComment:
      '既存ユーザーが誤って登録画面を開いた場合は、入力済みの電話番号を保持してログインへ案内してください。',
    copySuffix: '（コピー）',
    autoSnapshot: '自動スナップショット',
    restoreBackup: '復元前の自動バックアップ',
    systemAutoSave: '自動保存',
    collaborator: '共同編集者',
    docOwner: 'ドキュメント所有者',
    guest: 'ゲスト',
    defaultUser: 'ユーザー',
    aiDocTitle: 'AI で復元したフローチャート',
    nextStep: '次のステップ',
    sketchEmpty: '有効なフローチャートノードを認識できませんでした',
    otpSubject: 'Looma ログイン確認コード',
  },
  fr: {
    untitledDoc: 'Organigramme sans titre',
    demoDocTitle: 'Parcours d’inscription et de vérification',
    demoWelcomeTitle: 'Organigramme d’inscription et de validation (exemple)',
    demoWelcomeComment:
      'Si un utilisateur existant ouvre l’inscription par erreur, conservez le numéro déjà saisi et renvoyez-le vers la connexion.',
    copySuffix: ' (copie)',
    autoSnapshot: 'Instantané auto',
    restoreBackup: 'Sauvegarde avant restauration',
    systemAutoSave: 'Enregistré automatiquement',
    collaborator: 'Collaborateur',
    docOwner: 'Propriétaire du document',
    guest: 'Invité',
    defaultUser: 'Utilisateur',
    aiDocTitle: 'Organigramme reconstruit par IA',
    nextStep: 'Étape suivante',
    sketchEmpty: 'Aucun nœud d’organigramme n’a été reconnu',
    otpSubject: 'Code de connexion Looma',
  },
} as const satisfies Record<AppLocale, Record<string, string>>;

export type SystemStringKey = keyof (typeof SYSTEM_STRINGS)['zh-CN'];

export function systemString(locale: AppLocale, key: SystemStringKey): string {
  return SYSTEM_STRINGS[locale][key];
}

export function untitledDocumentTitle(locale: AppLocale): string {
  return systemString(locale, 'untitledDoc');
}

export function duplicateDocumentTitle(title: string, locale: AppLocale): string {
  return `${title}${systemString(locale, 'copySuffix')}`.slice(0, 120);
}

export function autoSnapshotLabel(locale: AppLocale, date: Date): string {
  const time = date.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${systemString(locale, 'autoSnapshot')} ${time}`;
}

const SKETCH_STATS_SUMMARY: Record<
  AppLocale,
  (stats: { nodeCount: number; edgeCount: number; frameCount: number }) => string
> = {
  'zh-CN': (stats) =>
    stats.frameCount > 0
      ? `识别出 ${stats.nodeCount} 个节点、${stats.edgeCount} 条连线与 ${stats.frameCount} 个分组容器`
      : `识别出 ${stats.nodeCount} 个节点与 ${stats.edgeCount} 条连线`,
  en: (stats) =>
    stats.frameCount > 0
      ? `Recognized ${stats.nodeCount} nodes, ${stats.edgeCount} connectors, and ${stats.frameCount} groups`
      : `Recognized ${stats.nodeCount} nodes and ${stats.edgeCount} connectors`,
  ja: (stats) =>
    stats.frameCount > 0
      ? `${stats.nodeCount} 個のノード、${stats.edgeCount} 本の接続、${stats.frameCount} 個のグループを認識しました`
      : `${stats.nodeCount} 個のノードと ${stats.edgeCount} 本の接続を認識しました`,
  fr: (stats) =>
    stats.frameCount > 0
      ? `${stats.nodeCount} nœuds, ${stats.edgeCount} liaisons et ${stats.frameCount} groupes reconnus`
      : `${stats.nodeCount} nœuds et ${stats.edgeCount} liaisons reconnus`,
};

const OTP_MAIL_TEXT: Record<AppLocale, (code: string) => string> = {
  'zh-CN': (code) => `你的验证码是 ${code}，10 分钟内有效。`,
  en: (code) => `Your code is ${code}. It expires in 10 minutes.`,
  ja: (code) => `確認コードは ${code} です。10 分以内に入力してください。`,
  fr: (code) => `Votre code est ${code}. Il expire dans 10 minutes.`,
};

export function sketchStatsSummary(
  locale: AppLocale,
  stats: { nodeCount: number; edgeCount: number; frameCount: number },
): string {
  return SKETCH_STATS_SUMMARY[locale](stats);
}

export function otpMailText(locale: AppLocale, code: string): string {
  return OTP_MAIL_TEXT[locale](code);
}

export const SYSTEM_RESTORE_BACKUP_LABELS = new Set<string>(
  SUPPORTED_LOCALES.map((locale) => SYSTEM_STRINGS[locale].restoreBackup),
);

export const NODE_DEFAULT_TEXT: Record<
  AppLocale,
  Record<
    | 'startEnd'
    | 'process'
    | 'decision'
    | 'io'
    | 'subprocess'
    | 'text'
    | 'frame'
    | 'ellipse'
    | 'sticky'
    | 'image'
    | 'embed'
    | 'freedraw'
    | 'line',
    string
  >
> = {
  'zh-CN': {
    startEnd: '开始',
    process: '流程步骤',
    decision: '条件判断',
    io: '输入数据',
    subprocess: '子流程模块',
    text: '说明文本',
    frame: '阶段分组',
    ellipse: '椭圆',
    sticky: '便签',
    image: '',
    embed: '',
    freedraw: '',
    line: '',
  },
  en: {
    startEnd: 'Start',
    process: 'Process step',
    decision: 'Decision',
    io: 'Input data',
    subprocess: 'Subprocess',
    text: 'Note',
    frame: 'Group',
    ellipse: 'Ellipse',
    sticky: 'Note',
    image: '',
    embed: '',
    freedraw: '',
    line: '',
  },
  ja: {
    startEnd: '開始',
    process: '処理ステップ',
    decision: '条件分岐',
    io: '入力データ',
    subprocess: 'サブプロセス',
    text: 'メモ',
    frame: 'グループ',
    ellipse: '楕円',
    sticky: '付箋',
    image: '',
    embed: '',
    freedraw: '',
    line: '',
  },
  fr: {
    startEnd: 'Début',
    process: 'Étape',
    decision: 'Décision',
    io: 'Données d’entrée',
    subprocess: 'Sous-processus',
    text: 'Note',
    frame: 'Groupe',
    ellipse: 'Ellipse',
    sticky: 'Note',
    image: '',
    embed: '',
    freedraw: '',
    line: '',
  },
};

export function localizedNodeDefaultText(
  locale: AppLocale,
  type: keyof (typeof NODE_DEFAULT_TEXT)['zh-CN'],
): string {
  return NODE_DEFAULT_TEXT[locale][type];
}

export const DEMO_DIAGRAM_TEXT: Record<
  AppLocale,
  {
    frame: string;
    start: string;
    validate: string;
    decision: string;
    login: string;
    sms: string;
    end: string;
    yes: string;
    no: string;
  }
> = {
  'zh-CN': {
    frame: '核心校验与建号阶段',
    start: '提交注册申请',
    validate: '校验手机号格式',
    decision: '账号是否已存在',
    login: '提示并跳转登录',
    sms: '发送短信验证码',
    end: '创建账号并登录',
    yes: '是',
    no: '否',
  },
  en: {
    frame: 'Validation and account creation',
    start: 'Submit registration',
    validate: 'Validate phone number',
    decision: 'Account already exists?',
    login: 'Prompt and go to login',
    sms: 'Send SMS code',
    end: 'Create account and sign in',
    yes: 'Yes',
    no: 'No',
  },
  ja: {
    frame: '検証とアカウント作成',
    start: '登録申請を送信',
    validate: '電話番号の形式を確認',
    decision: 'アカウントは既に存在するか',
    login: '案内してログインへ移動',
    sms: 'SMS 確認コードを送信',
    end: 'アカウントを作成してログイン',
    yes: 'はい',
    no: 'いいえ',
  },
  fr: {
    frame: 'Validation et création du compte',
    start: 'Envoyer la demande d’inscription',
    validate: 'Vérifier le numéro de téléphone',
    decision: 'Le compte existe-t-il déjà ?',
    login: 'Informer et ouvrir la connexion',
    sms: 'Envoyer le code SMS',
    end: 'Créer le compte et se connecter',
    yes: 'Oui',
    no: 'Non',
  },
};
