/**
 * Icons referenced by name from data (categories, module manifests).
 * Only the icons we use are bundled.
 */
import {
  ArrowLeftRight, BookOpen, Brain, CandyOff, Droplets, Footprints, Moon, PenLine, Banknote, Bike, Briefcase, Car, CarTaxiFront, Circle, CircleHelp, CirclePlus, Clapperboard, Coffee, CreditCard, Dumbbell, FileText, Flame,
  Fuel, Gauge, Gift, GraduationCap, HeartHandshake, HeartPulse, House, Landmark, Laptop, LayoutDashboard, MonitorSmartphone, Percent, PiggyBank, Pill, Plane,
  Receipt, Repeat, Settings, Sunrise, Shield, Shirt, ShoppingBag, ShoppingBasket, Smartphone, Sparkles, Stethoscope, Target, TrainFront, TrendingUp, Tv, Undo2, Upload, Users,
  Utensils, Wallet, Wifi, Wrench, Zap, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  "arrow-left-right": ArrowLeftRight, "book-open": BookOpen, brain: Brain, "candy-off": CandyOff, droplets: Droplets, footprints: Footprints, moon: Moon, "pen-line": PenLine, banknote: Banknote, bike: Bike, briefcase: Briefcase, car: Car, "car-taxi-front": CarTaxiFront, circle: Circle,
  "circle-help": CircleHelp, "plus-circle": CirclePlus, clapperboard: Clapperboard, coffee: Coffee, "credit-card": CreditCard, dumbbell: Dumbbell,
  "file-text": FileText, flame: Flame, fuel: Fuel, gauge: Gauge, gift: Gift, "graduation-cap": GraduationCap, "heart-handshake": HeartHandshake,
  "heart-pulse": HeartPulse, home: House, landmark: Landmark, laptop: Laptop, "layout-dashboard": LayoutDashboard, "monitor-smartphone": MonitorSmartphone,
  percent: Percent, "piggy-bank": PiggyBank, pill: Pill, plane: Plane, receipt: Receipt, repeat: Repeat, settings: Settings, sunrise: Sunrise, shield: Shield, shirt: Shirt,
  "shopping-bag": ShoppingBag, "shopping-basket": ShoppingBasket, smartphone: Smartphone, sparkles: Sparkles, stethoscope: Stethoscope, target: Target,
  "train-front": TrainFront, "trending-up": TrendingUp, tv: Tv, "undo-2": Undo2, upload: Upload, users: Users, utensils: Utensils, wallet: Wallet,
  wifi: Wifi, wrench: Wrench, zap: Zap,
};

export function Icon({ name, className }: { name: string | null | undefined; className?: string }) {
  const C = (name && ICONS[name]) || Circle;
  return <C className={cn("size-4", className)} aria-hidden />;
}

/** Category icon in a soft tinted square, coloured by the category group. */
const GROUP_TONE: Record<string, string> = {
  Income: "bg-money-soft text-money-strong",
  Home: "bg-[#eef1fb] text-[#4057b8] dark:bg-[#141b33] dark:text-[#8ea2f0]",
  Food: "bg-[#fdf0e6] text-[#c15a12] dark:bg-[#2c1a0d] dark:text-[#f59b5a]",
  Transport: "bg-[#e9f4fb] text-[#1d6fa3] dark:bg-[#0f2230] dark:text-[#6cb8e8]",
  Bills: "bg-[#f3edfb] text-[#7346c4] dark:bg-[#1f1733] dark:text-[#b195f0]",
  Lifestyle: "bg-[#fbecf3] text-[#b5386f] dark:bg-[#2d1220] dark:text-[#f08ab6]",
  Health: "bg-[#e8f6f4] text-[#13806f] dark:bg-[#0d2622] dark:text-[#5fd0bd]",
  Growth: "bg-[#fbf5e4] text-[#946c05] dark:bg-[#2a2410] dark:text-[#e3c45a]",
  People: "bg-[#fcebea] text-[#bb3c35] dark:bg-[#2e1412] dark:text-[#f08b84]",
  Money: "bg-surface-2 text-text-2",
  Other: "bg-surface-2 text-text-3",
};

export function CategoryIcon({ icon, group, size = "md", className }: { icon: string | null | undefined; group: string | null | undefined; size?: "sm" | "md" | "lg"; className?: string }) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-lg",
        size === "sm" && "size-6 rounded-md [&_svg]:size-3.5",
        size === "md" && "size-8 [&_svg]:size-4",
        size === "lg" && "size-10 [&_svg]:size-5",
        GROUP_TONE[group ?? "Other"] ?? GROUP_TONE.Other,
        className,
      )}
    >
      <Icon name={icon} />
    </span>
  );
}
