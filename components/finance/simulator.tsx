"use client";
import { useState } from "react";
import { cents, formatMoney } from "@/lib/finance/schema";
export default function Simulator() {
  const [price, setPrice] = useState("10000"),
    [cost, setCost] = useState("6500"),
    [commission, setCommission] = useState("10"),
    [overhead, setOverhead] = useState("0");
  const valid =
    [price, cost, overhead].every((v) => /^\d{1,12}(\.\d{1,2})?$/.test(v)) &&
    /^\d{1,3}(\.\d{1,2})?$/.test(commission) &&
    Number(commission) <= 100;
  const revenue = valid ? cents(price) : 0n,
    fee = valid ? (revenue * cents(commission) + 5000n) / 10000n : 0n;
  const contribution = valid ? revenue - cents(cost) - fee : 0n;
  return (
    <section className="panel p-5 grid gap-4">
      <h2>Simulador de precios</h2>
      <div className="grid sm:grid-cols-4 gap-3">
        {[
          ["Precio", price, setPrice],
          ["Coste directo", cost, setCost],
          ["Comisión %", commission, setCommission],
          ["Gastos generales", overhead, setOverhead],
        ].map(([label, value, update]) => (
          <label key={String(label)}>
            {String(label)}
            <input
              className="control"
              inputMode="decimal"
              value={String(value)}
              onChange={(e) => (update as (v: string) => void)(e.target.value)}
            />
          </label>
        ))}
      </div>
      {valid ? (
        <p>
          Comisión {formatMoney(fee)} · Contribución {formatMoney(contribution)}{" "}
          · Resultado operativo {formatMoney(contribution - cents(overhead))}·
          Margen{" "}
          {revenue ? formatMoney((contribution * 10000n) / revenue) : "0"}%
        </p>
      ) : (
        <p>Revisá los importes y el porcentaje.</p>
      )}
      <p>
        Simulación en una única moneda. Los porcentajes e importes se pueden
        editar.
      </p>
    </section>
  );
}
