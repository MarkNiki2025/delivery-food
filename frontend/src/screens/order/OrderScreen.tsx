"use client";

import { useQuery } from "@tanstack/react-query";
import { LoaderCircleIcon, MapIcon } from "lucide-react";
import { useParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { orderQuery } from "@/entities/order/order.queries";
import { toApiError } from "@/shared/api/api-error";
import { PaymentPanel } from "./components/PaymentPanel";

const KOPECKS_IN_HRYVNIA = 100;
const PAYMENT_POLL_MS = 2000;

export function OrderScreen() {
  const t = useTranslations("order");
  const format = useFormatter();
  const { id } = useParams<{ id: string }>();
  const [awaitingPayment, setAwaitingPayment] = useState(false);
  const query = useQuery({
    ...orderQuery(id),
    refetchInterval: (current) =>
      awaitingPayment && current.state.data?.status === "CREATED"
        ? PAYMENT_POLL_MS
        : false,
  });
  const markPaid = useCallback(() => setAwaitingPayment(true), []);
  const money = (kopecks: number) =>
    format.number(kopecks / KOPECKS_IN_HRYVNIA, {
      style: "currency",
      currency: "UAH",
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });

  if (query.isPending) {
    return (
      <main
        aria-busy="true"
        className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6"
      >
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-64 rounded-2xl" />
      </main>
    );
  }

  if (query.isError) {
    const notFound = [400, 403, 404].includes(toApiError(query.error).status);
    return (
      <main className="mx-auto flex max-w-3xl flex-col items-center gap-3 px-4 py-10 text-center">
        <p className="font-medium">
          {notFound ? t("notFound") : t("loadError")}
        </p>
        {!notFound && (
          <Button variant="outline" onClick={() => query.refetch()}>
            {t("retry")}
          </Button>
        )}
      </main>
    );
  }

  const order = query.data;
  const payable = order.status === "CREATED";

  return (
    <main
      className={`mx-auto flex flex-col gap-4 px-4 py-6 ${payable ? "max-w-5xl" : "max-w-3xl"}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">
          {t("title", { number: order.number })}
        </h1>
        <Badge variant="secondary">{t(`status.${order.status}`)}</Badge>
      </div>
      <div
        className={
          payable
            ? "grid items-start gap-4 lg:grid-cols-[1fr_22rem]"
            : "flex flex-col"
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed bg-card text-muted-foreground">
            <MapIcon className="size-8" aria-hidden />
            <p>{t("mapPlaceholder")}</p>
          </div>
          <section
            aria-labelledby="order-items"
            className="flex flex-col gap-3 rounded-2xl border bg-card p-5"
          >
            <h2 id="order-items" className="text-lg font-bold">
              {t("items")}
            </h2>
            <ul className="flex flex-col gap-2 text-sm">
              {order.items.map((item, index) => (
                <li
                  key={`${item.name}-${index}`}
                  className="flex justify-between gap-3"
                >
                  <span>
                    {item.name} × {item.quantity}
                    {item.options.length > 0 && (
                      <span className="block text-xs text-muted-foreground">
                        {item.options.map((option) => option.name).join(", ")}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0">{money(item.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <p className="flex justify-between border-t pt-3 font-bold">
              <span>{t("total")}</span>
              <span>{money(order.total)}</span>
            </p>
            <p className="text-sm text-muted-foreground">
              {[
                order.addressText,
                order.addressApartment &&
                  t("apartment", { value: order.addressApartment }),
              ]
                .filter(Boolean)
                .join(", ")}
            </p>
          </section>
        </div>
        {payable &&
          (awaitingPayment ? (
            <section
              aria-labelledby="payment-title"
              aria-live="polite"
              className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-6 text-center"
            >
              <LoaderCircleIcon
                className="size-6 animate-spin text-primary"
                aria-hidden
              />
              <h2 id="payment-title" className="font-bold">
                {t("payment.awaitingTitle")}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t("payment.awaiting")}
              </p>
            </section>
          ) : (
            <PaymentPanel
              orderId={order.id}
              amount={order.total}
              onPaid={markPaid}
            />
          ))}
      </div>
    </main>
  );
}
