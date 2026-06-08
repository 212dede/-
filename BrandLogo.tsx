import logo from "@/assets/logo.png";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  size?: number;
  className?: string;
  glow?: boolean;
}

export const BrandLogo = ({ size = 64, className, glow = false }: BrandLogoProps) => (
  <img
    src={logo}
    alt="شعار هيئة الهلال الأحمر"
    width={size}
    height={size}
    className={cn(
      "rounded-full select-none object-contain",
      glow && "animate-glow-pulse",
      className,
    )}
    style={{ width: size, height: size }}
    draggable={false}
  />
);
