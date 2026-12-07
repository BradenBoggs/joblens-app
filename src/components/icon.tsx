import {
  ArrowDown,
  ArrowUp,
  AtSign,
  Bell,
  BellOff,
  Camera,
  CheckCheck,
  Inbox,
  LifeBuoy,
  Check,
  Archive,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  CircleAlert,
  CircleCheck,
  CircleMinus,
  Clock,
  CloudCheck,
  CloudOff,
  CloudUpload,
  Compass,
  Ellipsis,
  FileCheck,
  FolderOpen,
  Folder,
  House,
  Image,
  Images,
  Link2,
  type LucideIcon,
  Mail,
  MessagesSquare,
  MessageSquare,
  MapPin,
  Phone,
  Play,
  Plus,
  RefreshCw,
  Reply,
  RotateCcw,
  ArchiveRestore,
  Search,
  Tag,
  ClipboardCheck,
  Pencil,
  User,
  Video,
  X,
  Zap,
  ZapOff,
  Trash2,
  Download,
  Share,
  PencilLine,
  Info,
  Calendar,
  File,
  Upload,
  FolderPlus,
  Lock,
  Users,
  MoveUpRight,
  Pen,
  Square,
  Type,
  Undo,
  Redo,
  Copy,
  Eye,
} from 'lucide-react-native';
import type { StyleProp, ViewStyle } from 'react-native';

/**
 * Every icon the app uses, by its Lucide name. Use the icon the web app uses for
 * the same thing (Media is `images`, Collections is `folder`, Checklists is
 * `clipboard-check`, Chat is `messages-square`), and add it here before using it.
 */
const icons = {
  'arrow-down': ArrowDown,
  'arrow-up': ArrowUp,
  'at-sign': AtSign,
  bell: Bell,
  'bell-off': BellOff,
  camera: Camera,
  'check-check': CheckCheck,
  inbox: Inbox,
  'life-buoy': LifeBuoy,
  check: Check,
  archive: Archive,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  circle: Circle,
  'circle-alert': CircleAlert,
  'circle-check': CircleCheck,
  'circle-minus': CircleMinus,
  clock: Clock,
  'cloud-check': CloudCheck,
  'cloud-off': CloudOff,
  'cloud-upload': CloudUpload,
  compass: Compass,
  ellipsis: Ellipsis,
  'file-check': FileCheck,
  'folder-open': FolderOpen,
  folder: Folder,
  house: House,
  image: Image,
  images: Images,
  'link-2': Link2,
  mail: Mail,
  'messages-square': MessagesSquare,
  'message-square': MessageSquare,
  'map-pin': MapPin,
  phone: Phone,
  play: Play,
  plus: Plus,
  'refresh-cw': RefreshCw,
  reply: Reply,
  'rotate-ccw': RotateCcw,
  'archive-restore': ArchiveRestore,
  search: Search,
  tag: Tag,
  'clipboard-check': ClipboardCheck,
  pencil: Pencil,
  user: User,
  video: Video,
  x: X,
  zap: Zap,
  'zap-off': ZapOff,
  'trash-2': Trash2,
  download: Download,
  share: Share,
  'pencil-line': PencilLine,
  info: Info,
  calendar: Calendar,
  file: File,
  upload: Upload,
  'folder-plus': FolderPlus,
  lock: Lock,
  users: Users,
  'move-up-right': MoveUpRight,
  pen: Pen,
  square: Square,
  type: Type,
  undo: Undo,
  redo: Redo,
  copy: Copy,
  eye: Eye,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof icons;

/** The one line weight for every icon: Lucide's 2, as on the web. Change it here to change the whole app. */
export const ICON_STROKE = 2;
/** The heavier weight that marks the current tab. */
export const ICON_STROKE_STRONG = 2.5;

type IconProps = {
  name: IconName;
  size: number;
  color: string;
  /** Heavier lines, for the current tab. */
  strong?: boolean;
  /** Fills the shape with its color, for small marks such as play. */
  filled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * The app's icon. Lines keep the same thickness on screen whatever the size, so
 * a 14-point icon and a 26-point icon look like one family.
 */
export function Icon({ name, size, color, strong = false, filled = false, style }: IconProps) {
  const Glyph = icons[name];

  return (
    <Glyph
      size={size}
      color={color}
      style={style}
      fill={filled ? color : 'none'}
      // Lucide draws on a 24-unit grid; this keeps the line the same thickness at every size.
      strokeWidth={((strong ? ICON_STROKE_STRONG : ICON_STROKE) * 24) / size}
    />
  );
}
