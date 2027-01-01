import type { Icon } from '@phosphor-icons/react/dist/lib/types';
import { ChartPieIcon } from '@phosphor-icons/react/dist/ssr/ChartPie';
import { GearSixIcon } from '@phosphor-icons/react/dist/ssr/GearSix';
import { UserIcon } from '@phosphor-icons/react/dist/ssr/User';
import { UsersIcon } from '@phosphor-icons/react/dist/ssr/Users';
import { XSquare } from '@phosphor-icons/react/dist/ssr/XSquare';
import { FileText as FileTextIcon } from '@phosphor-icons/react/dist/ssr/FileText';
import { CurrencyDollar as CurrencyDollarIcon } from '@phosphor-icons/react/dist/ssr/CurrencyDollar';
import { Package as PackageIcon } from '@phosphor-icons/react/dist/ssr/Package';
import { ClipboardText as ClipboardTextIcon } from '@phosphor-icons/react/dist/ssr/ClipboardText';
import { Wrench as WrenchIcon } from '@phosphor-icons/react/dist/ssr/Wrench';
import { Buildings as BuildingsIcon } from '@phosphor-icons/react/dist/ssr/Buildings';
import { Stack as StackIcon } from '@phosphor-icons/react/dist/ssr/Stack';
import { Receipt as ReceiptIcon } from '@phosphor-icons/react/dist/ssr/Receipt';
import { Truck as TruckIcon } from '@phosphor-icons/react/dist/ssr/Truck';
import { ArrowCounterClockwise as ArrowCounterClockwiseIcon } from '@phosphor-icons/react/dist/ssr/ArrowCounterClockwise';
import { ShieldCheck as ShieldCheckIcon } from '@phosphor-icons/react/dist/ssr/ShieldCheck';
import { Pulse as PulseIcon } from '@phosphor-icons/react/dist/ssr/Pulse';
import { VideoCamera as VideoCameraIcon } from '@phosphor-icons/react/dist/ssr/VideoCamera';

export const navIcons = {
  'chart-pie': ChartPieIcon,
  'gear-six': GearSixIcon,
  'x-square': XSquare,
  'user': UserIcon,
  'users': UsersIcon,
  'file-text': FileTextIcon,
  'currency-dollar': CurrencyDollarIcon,
  'package': PackageIcon,
  'truck': TruckIcon,
  'clipboard-text': ClipboardTextIcon,
  'wrench': WrenchIcon,
  'buildings': BuildingsIcon,
  'stack': StackIcon,
  'receipt': ReceiptIcon,
  'arrow-counter-clockwise': ArrowCounterClockwiseIcon,
  'shield-check': ShieldCheckIcon,
  'pulse': PulseIcon,
  'activity': PulseIcon,
  'video-camera': VideoCameraIcon,
} as Record<string, Icon>;
