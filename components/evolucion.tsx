"use client";

// Pestaña EVOLUCIÓN: cómo cambian las ventas mes a mes dentro del rango elegido.
// Crecimiento frente al mes anterior y frente al mismo mes del año pasado, ticket
// medio, inversión en anuncios y pedidos por canal mes a mes.
//
// El mes en curso está incompleto: para no compararlo contra meses enteros, sus
// variaciones se calculan contra la parte proporcional del mes de referencia
// (mismo punto del mes) y se marcan como «a ritmo».

import React from "react";
import type { PanelData, MonthPoint } from "@/lib/types";
import { CHANNELS, CHANNEL_META, emptySplit, addSplit } from "@/lib/attribution";
import { eur, eur1, num, delta } from "@/lib/format";
import { Kpi, Legend } from "./ui";
import { MonthlyStack, ChannelMix, channelLegend } from "./charts";

const daysInMonth = (key: string) => new Date(parseInt(key.slice(0, 4), 10), parseInt(key.slice(5, 7), 10), 0).getDate();

// Fracción transcurrida del mes en curso (1 si el mes está cerrado).
function progress(m: MonthPoint, today: string): number {
  if (!m.partial || today.slice(0, 7) !== m.key) return 1;
  return Math.min(parseInt(today.slice(8, 10), 10) / daysInMonth(m.key), 1);
}

// ¿El mes tiene algún pedido con canal? (los meses del histórico no lo guardan)
const hasCh = (m: MonthPoint) => Boolean(m.ordersByChannel && CHANNELS.some((c) => (m.ordersByChannel as Record<string, number>)[c] > 0));

const adSpend = (m: MonthPoint) => m.googleSpend + (m.metaSpend ?? 0);

function Delta({ curr, prev }: { curr: number; prev: number | undefined }) {
  if (prev === undefined || !prev) return <span className="flat">—</span>;
  const d = delta(curr, prev);
  return <span className={d.cls}>{d.text}</span>;
}

export function EvolucionView({ data }: { data: PanelData }) {
  const months = data.months;
  const rows = months.map((m, i) => {
    const f = progress(m, data.today);
    const prevM = i > 0 ? months[i - 1] : undefined;
    return {
      m,
      f,
      // Referencias proporcionales cuando el mes va a medias.
      prevMonth: prevM ? prevM.webTotal * f : undefined,
      prevYear: m.prevYearWebTotal !== undefined ? m.prevYearWebTotal * f : undefined,
    };
  });

  // KPIs: último mes cerrado del rango frente a su anterior y frente al año pasado.
  const closed = rows.filter((r) => r.f === 1);
  const last = closed[closed.length - 1];
  const beforeLast = closed[closed.length - 2];
  const first = rows[0];
  const lastAll = rows[rows.length - 1];
  const totalRange = months.reduce((a, m) => a + m.webTotal, 0);
  const prevRange = rows.every((r) => r.prevYear !== undefined) ? rows.reduce((a, r) => a + (r.prevYear || 0), 0) : undefined;
  const yoyRange = prevRange !== undefined ? delta(totalRange, prevRange) : null;
  const momLast = last && beforeLast ? delta(last.m.webTotal, beforeLast.m.webTotal) : null;
  const aovFirst = first?.m.aov || 0;
  const aovLast = lastAll?.m.aov || 0;
  const aovD = aovFirst ? delta(aovLast, aovFirst) : null;

  const hasChannels = months.some(hasCh);
  const periodSplit = months.reduce((a, m) => (m.webByChannel ? addSplit(a, m.webByChannel) : a), emptySplit());
  const periodOrders = months.reduce((a, m) => (m.ordersByChannel ? addSplit(a, m.ordersByChannel) : a), emptySplit());
  const periodOrdersTotal = months.reduce((a, m) => a + m.webOrders, 0);

  return (
    <main>
      <section className="kpis">
        <Kpi
          lab="Ventas web del periodo"
          val={eur(totalRange)}
          sub={yoyRange ? undefined : `${months.length} meses · sin histórico para comparar`}
          subHtml={yoyRange ? `<span class="${yoyRange.cls}">${yoyRange.text}</span> vs mismo periodo del año pasado` : undefined}
        />
        <Kpi
          lab="Último mes cerrado"
          val={last ? eur(last.m.webTotal) : "—"}
          sub={last && !momLast ? last.m.label : undefined}
          subHtml={last && momLast ? `${last.m.label} · <span class="${momLast.cls}">${momLast.text}</span> vs ${beforeLast.m.label}` : undefined}
        />
        <Kpi
          lab="Ticket medio"
          val={eur1(aovLast)}
          sub={aovD ? undefined : lastAll?.m.label}
          subHtml={aovD ? `${lastAll.m.label} · <span class="${aovD.cls}">${aovD.text}</span> vs ${first.m.label}` : undefined}
        />
        <Kpi
          lab="Pedidos web"
          val={num(lastAll?.m.webOrders || 0)}
          sub={lastAll ? `${lastAll.m.label}${lastAll.m.partial ? " (en curso)" : ""} · ${num(first.m.webOrders)} en ${first.m.label}` : undefined}
        />
      </section>

      <section className="grid">
        <div className="card">
          <h3>Ventas web por canal · mes a mes</h3>
          <div className="cap">Cada barra es un mes, apilada por canal. Los meses sin detalle de canal salen en un solo color.</div>
          <Legend items={channelLegend()} />
          <MonthlyStack months={months} />
        </div>
        <div className="card">
          <h3>Canales · total del periodo</h3>
          <div className="cap">Ventas y pedidos web de cada canal en los meses elegidos</div>
          <ChannelMix split={periodSplit} orders={periodOrders} totalOrders={periodOrdersTotal} />
        </div>
      </section>

      <section>
        <div className="card">
          <h3>Evolución mes a mes</h3>
          <div className="cap">El mes en curso se compara a ritmo: contra la misma parte del mes de referencia.</div>
          <div style={{ overflowX: "auto" }}>
            <table className="ptable evo">
              <thead>
                <tr>
                  <th>Mes</th>
                  <th>Ventas web</th>
                  <th>vs mes anterior</th>
                  <th>vs año pasado</th>
                  <th>Pedidos</th>
                  <th>Ticket medio</th>
                  <th>Inversión anuncios</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ m, f, prevMonth, prevYear }) => (
                  <tr key={m.key}>
                    <td>{m.label}{f < 1 && <span className="flat"> · a ritmo</span>}</td>
                    <td className="num">{eur(m.webTotal)}</td>
                    <td className="num"><Delta curr={m.webTotal} prev={prevMonth} /></td>
                    <td className="num"><Delta curr={m.webTotal} prev={prevYear} /></td>
                    <td className="num">{num(m.webOrders)}</td>
                    <td className="num">{eur1(m.aov)}</td>
                    <td className="num">{adSpend(m) ? eur(adSpend(m)) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section>
        <div className="card">
          <h3>Pedidos por canal · mes a mes</h3>
          <div className="cap">Número de pedidos web de cada canal (atribución propia por los parámetros de campaña del pedido)</div>
          {hasChannels ? (
            <div style={{ overflowX: "auto" }}>
              <table className="ptable evo">
                <thead>
                  <tr>
                    <th>Canal</th>
                    {months.map((m) => <th key={m.key}>{m.label}{m.partial ? "*" : ""}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {CHANNELS.map((c) => (
                    <tr key={c}>
                      <td><span className="sw" style={{ background: `var(${CHANNEL_META[c].varName})`, display: "inline-block", marginRight: 7 }} />{CHANNEL_META[c].label}</td>
                      {months.map((m) => (
                        <td key={m.key} className="num">{hasCh(m) ? num((m.ordersByChannel as Record<string, number>)[c] || 0) : "—"}</td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <td style={{ color: "var(--muted)" }}>Sin canal (histórico)</td>
                    {months.map((m) => {
                      const withCh = m.ordersByChannel ? CHANNELS.reduce((a, c) => a + ((m.ordersByChannel as Record<string, number>)[c] || 0), 0) : 0;
                      const rest = Math.max(m.webOrders - withCh, 0);
                      return <td key={m.key} className="num flat">{rest ? num(rest) : "—"}</td>;
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="note"><span>ℹ︎</span><span>Aún no hay pedidos con canal en este rango. Shopify solo da el detalle de cada pedido de los últimos ~60 días; los meses anteriores vienen del histórico, que solo guarda totales.</span></div>
          )}
          <div className="note" style={{ marginTop: 10 }}><span>*</span><span>Mes en curso.</span></div>
        </div>
      </section>
    </main>
  );
}
