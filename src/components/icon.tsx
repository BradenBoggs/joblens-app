import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  CheckCheck,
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
  Folders,
  House,
  Image,
  Images,
  type LucideIcon,
  Mail,
  MessageCircle,
  MessageCircleMore,
  Navigation,
  Phone,
  Play,
  Plus,
  RefreshCw,
  Reply,
  RotateCcw,
  Search,
  SquareCheckBig,
  SquarePen,
  User,
  Video,
  X,
  Zap,
  ZapOff,
} from 'lucide-react-native';
import type { StyleProp, ViewStyle } from 'react-native';

/**
 * Every icon the app uses, by its Lucide name (the web app uses the same set).
 * Add an icon here before using it, so the app's icons stay one family.
 */
const icons = {
  'arrow-down': ArrowDown,
  'arrow-up': ArrowUp,
  camera: Camera,
  check: Check,
  'check-check': CheckCheck,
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
  folders: Folders,
  house: House,
  image: Image,
  images: Images,
  mail: Mail,
  'message-circle': MessageCircle,
  'message-circle-more': MessageCircleMore,
  navigation: Navigation,
  phone: Phone,
  play: Play,
  plus: Plus,
  'refresh-cw': RefreshCw,
  reply: Reply,
  'rotate-ccw': RotateCcw,
  search: Search,
  'square-check-big': SquareCheckBig,
  'square-pen': SquarePen,
  user: User,
  video: Video,
  x: X,
  zap: Zap,
  'zap-off': ZapOff,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof icons;

/** The one line weight for every icon, at any size. Change it here to change the whole app. */
export const ICON_STROKE = 2.25;
/** The heavier weight that marks the current tab. */
export const ICON_STROKE_STRONG = 2.75;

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
