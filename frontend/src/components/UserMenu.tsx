"use client";

import { BanknoteIcon, LogOutIcon, ReceiptIcon, UserIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useLogout } from "@/features/auth/hooks/useLogout";
import { useAuthStore } from "@/features/auth/model/auth.store";
import { useCurrencySymbol } from "@/features/currency/hooks/useCurrencySymbol";
import { CURRENCIES, useCurrencyStore, type Currency } from "@/features/currency/model/currency.store";
import { Link } from "@/i18n/navigation";

export function UserMenu() {
  const t = useTranslations();
  const { status, user } = useAuthStore();
  const logout = useLogout();
  const currency = useCurrencyStore((state) => state.currency);
  const setCurrency = useCurrencyStore((state) => state.setCurrency);
  const symbol = useCurrencySymbol();

  useEffect(() => {
    void useCurrencyStore.persist.rehydrate();
  }, []);

  if (status === "loading") return <Skeleton className="h-8 w-20" />;

  if (!user) {
    return (
      <Link href="/login" className={buttonVariants({ size: "sm" })}>
        {t("auth.login")}
      </Link>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={buttonVariants({ variant: "outline", size: "xs" })}
      >
        <UserIcon />
        <span className="hidden max-w-32 truncate md:inline desktop-only">{user.name}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate">
            {user.email}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {user.role === "CLIENT" && (
          <DropdownMenuItem render={<Link href="/orders" />}>
            <ReceiptIcon />
            {t("common.pages.orders")}
          </DropdownMenuItem>
        )}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <BanknoteIcon />
            {t("common.currency.label")}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
              value={currency}
              onValueChange={(value: Currency) => setCurrency(value)}
            >
              {CURRENCIES.map((code) => (
                <DropdownMenuRadioItem key={code} value={code}>
                  <span className="w-5 text-muted-foreground">{symbol(code)}</span>
                  {t(`common.currency.${code}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={logout.isPending}
          onClick={() => logout.mutate()}
        >
          <LogOutIcon />
          {t("auth.logout")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
