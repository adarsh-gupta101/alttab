"use client";

import { useState } from "react";
import clsx from "clsx";
import { CopyButton, Pane, Segmented } from "@/components/ui/kit";

type Row = [network: string, number: string, note: string];

const STRIPE: Row[] = [
  ["Visa", "4242 4242 4242 4242", "Succeeds"], ["Visa (debit)", "4000 0566 5566 5556", "Succeeds"], ["Mastercard", "5555 5555 5555 4444", "Succeeds"], ["Mastercard (2-series)", "2223 0031 2200 3222", "Succeeds"],
  ["Mastercard (debit)", "5200 8282 8282 8210", "Succeeds"], ["American Express", "3782 822463 10005", "Succeeds (4-digit CVC)"], ["Discover", "6011 1111 1111 1117", "Succeeds"], ["Diners Club", "3056 9300 0902 0004", "Succeeds"],
  ["JCB", "3566 0020 2036 0505", "Succeeds"], ["UnionPay", "6200 0000 0000 0005", "Succeeds"], ["Visa", "4000 0000 0000 0002", "Declined (generic)"], ["Visa", "4000 0000 0000 9995", "Declined (insufficient funds)"],
  ["Visa", "4000 0000 0000 0069", "Declined (expired card)"], ["Visa", "4000 0000 0000 0127", "Declined (incorrect CVC)"], ["Visa", "4000 0027 6000 3184", "Requires 3D Secure authentication"],
];
const RAZORPAY: Row[] = [
  ["Visa (domestic)", "4100 2800 0000 1007", "Succeeds"], ["Mastercard (domestic)", "5500 6700 0000 1002", "Succeeds"], ["RuPay", "6527 6589 0000 1005", "Succeeds"], ["Visa (international)", "4012 8888 8888 1881", "Succeeds"],
  ["Mastercard (international)", "5104 0600 0000 0008", "Succeeds"],
];
const GENERIC: Row[] = [
  ["Visa", "4111 1111 1111 1111", "Classic test number"], ["Visa", "4012 8888 8888 1881", ""], ["Mastercard", "5105 1051 0510 5100", ""], ["Mastercard", "5555 5555 5555 4444", ""],
  ["American Express", "3714 496353 98431", ""], ["Discover", "6011 0009 9013 9424", ""], ["JCB", "3530 1113 3330 0000", ""], ["Diners Club", "3852 0000 0232 37", "14 digits"], ["Maestro", "6759 6498 2643 8453", ""],
];

function luhnDigit(partial: string) {
  let sum = 0;
  for (let i = 0; i < partial.length; i++) {
    let n = +partial[partial.length - 1 - i];
    if (i % 2 === 0) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return (10 - (sum % 10)) % 10;
}
function generate(prefix: string, len: number) {
  let s = prefix;
  const r = crypto.getRandomValues(new Uint8Array(len));
  for (let i = 0; s.length < len - 1; i++) s += String(r[i] % 10);
  return s + luhnDigit(s);
}
const GEN: [string, string[], number][] = [["Visa", ["4"], 16], ["Mastercard", ["51", "52", "53", "54", "55", "2221", "2720"], 16], ["American Express", ["34", "37"], 15], ["Discover", ["6011", "65"], 16], ["RuPay", ["60", "6521", "8"], 16], ["JCB", ["3528", "3589"], 16]];

export default function TestCards() {
  const [tab, setTab] = useState<"stripe" | "razorpay" | "generic" | "generate">("stripe");
  const [gen, setGen] = useState<string[]>([]);
  const rows = tab === "stripe" ? STRIPE : tab === "razorpay" ? RAZORPAY : GENERIC;
  const exp = `12/${String((new Date().getFullYear() + 3) % 100)}`;
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-[13px]">
        These numbers only work in <b>test / sandbox mode</b>. They pass the Luhn check but are not real cards and cannot be charged.
      </div>
      <Segmented value={tab} onChange={setTab} options={[["stripe", "Stripe"], ["razorpay", "Razorpay"], ["generic", "Generic (PayPal, Braintree, Adyen…)"], ["generate", "Generate Luhn-valid"]]} />
      {tab !== "generate" ? (
        <Pane title={`Use any future expiry (e.g. ${exp}) and any CVC (3 digits, 4 for Amex)`}>
          <table className="w-full text-[13px]">
            <tbody>
              {rows.map(([n, num, note], i) => (
                <tr key={i} className="group border-b border-border last:border-0">
                  <td className="px-3.5 py-2.5 font-medium">{n}</td>
                  <td className="px-3.5 py-2.5 font-mono tracking-wide">{num}</td>
                  <td className={clsx("px-3.5 py-2.5 text-[12.5px]", /Declined/.test(note) ? "text-bad" : /3D/.test(note) ? "text-warn" : "text-muted")}>{note}</td>
                  <td className="w-12"><CopyButton text={num.replace(/\s/g, "")} label="" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Pane>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {GEN.map(([n, prefixes, len]) => (
              <button key={n} onClick={() => setGen(Array.from({ length: 5 }, () => generate(prefixes[Math.floor(Math.random() * prefixes.length)], len)))} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-[13px] hover:border-accent">
                5 × {n}
              </button>
            ))}
          </div>
          {gen.length > 0 && (
            <Pane title="Luhn-valid numbers (for form validation tests only)" actions={<CopyButton text={gen.join("\n")} label="Copy all" />}>
              <ul className="divide-y divide-border">{gen.map((g) => <li key={g} className="flex justify-between px-3.5 py-2 font-mono text-[13px]">{g.replace(/(.{4})/g, "$1 ").trim()}<CopyButton text={g} label="" /></li>)}</ul>
            </Pane>
          )}
        </div>
      )}
    </div>
  );
}
