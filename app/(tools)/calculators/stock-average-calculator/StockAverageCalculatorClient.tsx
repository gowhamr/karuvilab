"use client";

import { useState, useMemo, useCallback, memo } from "react";
import { MetricCard } from "@/components/ui/MetricCard";
import { CopyButton } from "@/components/ui/CopyButton";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { Plus, Trash2 } from "lucide-react";

interface BuyOrder {
  id: string;
  quantity: number;
  price: number;
}

const StockAverageCalculatorClient = memo(function StockAverageCalculatorClient() {
  const [orders, setOrders] = useState<BuyOrder[]>([
    { id: '1', quantity: 10, price: 100 },
    { id: '2', quantity: 5, price: 120 },
  ]);

  const result = useMemo(() => {
    let totalQty = 0;
    let totalCost = 0;

    orders.forEach((o) => {
      const qty = Math.max(0, o.quantity);
      const price = Math.max(0, o.price);
      totalQty += qty;
      totalCost += qty * price;
    });

    const average = totalQty > 0 ? totalCost / totalQty : 0;

    return { totalQty, totalCost, average };
  }, [orders]);

  const addOrder = useCallback(() => {
    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `order-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setOrders((prev) => [...prev, { id, quantity: 0, price: 0 }]);
  }, []);

  const removeOrder = useCallback((id: string) => {
    setOrders((prev) => (prev.length > 1 ? prev.filter((o) => o.id !== id) : prev));
  }, []);

  const updateOrder = useCallback((id: string, field: "quantity" | "price", val: number) => {
    const safeVal = Number.isFinite(val) ? Math.max(0, val) : 0;
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, [field]: safeVal } : o)));
  }, []);

  const summary = `Stock Average Calculator Results\n----------------------\nOrders: ${orders.length}\nTotal Quantity: ${result.totalQty}\nTotal Investment: ₹${result.totalCost.toLocaleString("en-IN")}\nAverage Buy Price: ₹${result.average.toLocaleString("en-IN", { maximumFractionDigits: 2 })}\n\nGenerated via KaruviLab`;

  const inputPanel = (
    <div className="space-y-4">
      <div className="hidden md:grid grid-cols-7 gap-4 mb-2" aria-hidden="true">
        <div className="col-span-3 text-xs font-black uppercase tracking-wider text-text-muted px-2">Quantity</div>
        <div className="col-span-3 text-xs font-black uppercase tracking-wider text-text-muted px-2">Price per Share (₹)</div>
        <div className="col-span-1"></div>
      </div>

      {orders.map((order, idx) => (
        <div key={order.id} className="grid grid-cols-1 md:grid-cols-7 gap-3 md:gap-4 items-end bg-bg/20 p-3 rounded-xl border border-border/50">
          <div className="col-span-3">
            <label htmlFor={`order-qty-${order.id}`} className="md:sr-only text-xs font-black uppercase tracking-wider text-text-muted mb-1 block">
              Order {idx + 1} Quantity
            </label>
            <input
              id={`order-qty-${order.id}`}
              type="number"
              min={0}
              step="any"
              value={order.quantity || ""}
              onChange={(e) => updateOrder(order.id, 'quantity', Number(e.target.value))}
              className="w-full px-4 py-2.5 min-h-11 bg-surface border border-border rounded-lg focus:ring-2 focus:ring-border-focus outline-none transition-all text-sm font-bold tabular-nums"
              placeholder="Qty"
            />
          </div>
          <div className="col-span-3">
            <label htmlFor={`order-price-${order.id}`} className="md:sr-only text-xs font-black uppercase tracking-wider text-text-muted mb-1 block">
              Order {idx + 1} Buy Price
            </label>
            <input
              id={`order-price-${order.id}`}
              type="number"
              min={0}
              step="any"
              value={order.price || ""}
              onChange={(e) => updateOrder(order.id, 'price', Number(e.target.value))}
              className="w-full px-4 py-2.5 min-h-11 bg-surface border border-border rounded-lg focus:ring-2 focus:ring-border-focus outline-none transition-all text-sm font-bold tabular-nums"
              placeholder="Price"
            />
          </div>
          <div className="col-span-1 flex justify-end">
            <button
              type="button"
              onClick={() => removeOrder(order.id)}
              disabled={orders.length <= 1}
              className="p-2 min-w-11 min-h-11 flex items-center justify-center text-text-muted hover:text-error hover:bg-error/10 disabled:opacity-30 disabled:cursor-not-allowed rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              title={orders.length <= 1 ? "At least one buy order is required" : `Remove Order ${idx + 1}`}
              aria-label={`Remove buy order ${idx + 1}`}
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={addOrder}
        className="w-full py-3 min-h-11 flex items-center justify-center gap-2 border-2 border-dashed border-border rounded-xl text-text-muted hover:border-primary hover:text-primary transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
      >
        <Plus className="w-4 h-4 group-hover:scale-110 transition-transform" aria-hidden="true" />
        <span className="text-xs font-bold uppercase tracking-wider">Add Buy Order</span>
      </button>
    </div>
  );

  const outputPanel = (
    <div className="space-y-6 flex flex-col h-full">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
        <MetricCard label="Average Buy Price" value={"₹" + result.average.toLocaleString("en-IN", { maximumFractionDigits: 2 })} accent />
        <MetricCard label="Total Quantity" value={result.totalQty.toString()} />
        <MetricCard label="Total Investment" value={"₹" + result.totalCost.toLocaleString("en-IN")} />
      </div>

      <div className="flex justify-end mt-auto pt-4 border-t border-border/50">
        <CopyButton text={summary} label="Copy Summary" />
      </div>
    </div>
  );

  return (
    <ToolWorkspace
      layout="stacked"
      input={inputPanel}
      output={outputPanel}
    />
  );
});

export default StockAverageCalculatorClient;
