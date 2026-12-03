"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Plus, Trash2 } from "lucide-react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { Button, CopyButton, Pane, Segmented, Select, Status, TextArea, TextInput, Toggle } from "@/components/ui/kit";

const SERVICES: Record<string, string[]> = {
  s3: ["GetObject", "PutObject", "DeleteObject", "ListBucket", "GetBucketLocation", "PutObjectAcl", "GetObjectVersion", "*"],
  dynamodb: ["GetItem", "PutItem", "UpdateItem", "DeleteItem", "Query", "Scan", "BatchGetItem", "BatchWriteItem", "DescribeTable", "*"],
  lambda: ["InvokeFunction", "GetFunction", "UpdateFunctionCode", "ListFunctions", "*"],
  sqs: ["SendMessage", "ReceiveMessage", "DeleteMessage", "GetQueueAttributes", "GetQueueUrl", "*"],
  sns: ["Publish", "Subscribe", "ListTopics", "*"],
  ec2: ["DescribeInstances", "StartInstances", "StopInstances", "RebootInstances", "RunInstances", "TerminateInstances", "*"],
  logs: ["CreateLogGroup", "CreateLogStream", "PutLogEvents", "DescribeLogStreams", "*"],
  secretsmanager: ["GetSecretValue", "DescribeSecret", "ListSecrets", "*"],
  ssm: ["GetParameter", "GetParameters", "GetParametersByPath", "PutParameter", "*"],
  kms: ["Decrypt", "Encrypt", "GenerateDataKey", "DescribeKey", "*"],
  ecr: ["GetAuthorizationToken", "BatchGetImage", "GetDownloadUrlForLayer", "PutImage", "InitiateLayerUpload", "UploadLayerPart", "CompleteLayerUpload", "*"],
  cloudwatch: ["PutMetricData", "GetMetricData", "ListMetrics", "*"],
};

interface Stmt { sid: string; effect: "Allow" | "Deny"; service: string; actions: string[]; resources: string; condition: string }

function Iam() {
  const [stmts, setStmts] = useState<Stmt[]>([
    { sid: "ReadUploads", effect: "Allow", service: "s3", actions: ["GetObject", "ListBucket"], resources: "arn:aws:s3:::my-uploads\narn:aws:s3:::my-uploads/*", condition: "" },
    { sid: "WriteLogs", effect: "Allow", service: "logs", actions: ["CreateLogStream", "PutLogEvents"], resources: "arn:aws:logs:*:*:log-group:/aws/lambda/my-fn:*", condition: "" },
  ]);
  const set = (i: number, p: Partial<Stmt>) => setStmts(stmts.map((s, j) => (j === i ? { ...s, ...p } : s)));
  const policy = useMemo(() => ({
    Version: "2012-10-17",
    Statement: stmts.map((s) => {
      let cond: unknown;
      try { cond = s.condition.trim() ? JSON.parse(s.condition) : undefined; } catch { cond = undefined; }
      const res = s.resources.split("\n").map((r) => r.trim()).filter(Boolean);
      return { ...(s.sid ? { Sid: s.sid } : {}), Effect: s.effect, Action: s.actions.length === 1 ? `${s.service}:${s.actions[0]}` : s.actions.map((a) => `${s.service}:${a}`), Resource: res.length === 1 ? res[0] : res.length ? res : "*", ...(cond ? { Condition: cond } : {}) };
    }),
  }), [stmts]);
  const json = JSON.stringify(policy, null, 2);
  const warns = stmts.flatMap((s) => [s.actions.includes("*") && s.effect === "Allow" && `${s.sid || s.service}: ${s.service}:* grants every ${s.service} action. Prefer listing actions.`, s.effect === "Allow" && /^\*$/.test(s.resources.trim()) && `${s.sid || s.service}: Resource "*" applies to all resources.`, s.service === "s3" && s.actions.includes("ListBucket") && s.resources.split("\n").every((r) => r.trim().endsWith("/*")) && `${s.sid}: s3:ListBucket needs the bucket ARN (without /*).`].filter(Boolean) as string[]);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <div className="space-y-3">
        {stmts.map((s, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-border bg-surface p-3 shadow-card">
            <div className="flex flex-wrap items-center gap-2">
              <TextInput value={s.sid} onChange={(e) => set(i, { sid: e.target.value.replace(/[^\w]/g, "") })} placeholder="Sid" className="w-36" />
              <Segmented size="sm" value={s.effect} onChange={(effect) => set(i, { effect })} options={[["Allow", "Allow"], ["Deny", "Deny"]]} />
              <Select value={s.service} onChange={(service) => set(i, { service, actions: [] })} options={Object.keys(SERVICES).map((k) => [k, k] as [string, string])} />
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setStmts(stmts.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
            <div className="flex flex-wrap gap-1">{SERVICES[s.service].map((a) => <button key={a} onClick={() => set(i, { actions: s.actions.includes(a) ? s.actions.filter((x) => x !== a) : [...s.actions, a] })} className={clsx("rounded-md border px-2 py-0.5 font-mono text-[11.5px]", s.actions.includes(a) ? (a === "*" ? "border-warn bg-warn/15" : "border-accent bg-accent-soft") : "border-border text-faint")}>{a}</button>)}</div>
            <TextArea value={s.resources} onChange={(e) => set(i, { resources: e.target.value })} rows={2} placeholder="Resource ARNs, one per line (* = all)" className="rounded-lg border border-border" />
            <TextArea value={s.condition} onChange={(e) => set(i, { condition: e.target.value })} rows={2} placeholder='Condition JSON (optional), e.g. {"IpAddress": {"aws:SourceIp": "203.0.113.0/24"}}' className="rounded-lg border border-border" />
          </div>
        ))}
        <Button onClick={() => setStmts([...stmts, { sid: "", effect: "Allow", service: "dynamodb", actions: ["GetItem"], resources: "arn:aws:dynamodb:us-east-1:123456789012:table/MyTable", condition: "" }])}><Plus className="h-4 w-4" /> Statement</Button>
      </div>
      <div className="space-y-3">
        {warns.map((w) => <Status key={w} kind="error">{w}</Status>)}
        <Pane title="IAM policy" actions={<CopyButton text={json} />}><pre className="max-h-[600px] overflow-auto p-4 font-mono text-[12.5px]">{json}</pre></Pane>
        <p className="text-xs text-faint">Validate in the IAM console&apos;s policy editor (Access Analyzer) before attaching.</p>
      </div>
    </div>
  );
}

function Arn() {
  const [text, setText] = usePref("arn:text", "arn:aws:s3:::my-bucket/uploads/photo.jpg\narn:aws:iam::123456789012:role/service-role/MyLambdaRole\narn:aws:lambda:us-east-1:123456789012:function:resize-image:prod\narn:aws:dynamodb:eu-west-1:123456789012:table/Orders/index/byCustomer\narn:aws-cn:ec2:cn-north-1:123456789012:instance/i-0abc123def456\narn:aws:sqs:us-west-2:123456789012:jobs.fifo");
  const rows = text.split("\n").map((l) => l.trim()).filter(Boolean).map((arn) => {
    const p = arn.split(":");
    if (p[0] !== "arn" || p.length < 6) return { arn, error: "Not an ARN (format arn:partition:service:region:account:resource)" };
    const resource = p.slice(5).join(":");
    const m = resource.match(/^([^/:]+)[/:](.*)$/);
    return { arn, partition: p[1], service: p[2], region: p[3] || "(global)", account: p[4] || "(none)", resourceType: m ? m[1] : "", resourceId: m ? m[2] : resource };
  });
  return (
    <div className="space-y-4">
      <Pane title="ARNs (one per line)"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={6} /></Pane>
      <Pane title="Parsed">
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead className="bg-surface-2 text-left text-[11.5px] text-muted"><tr>{["Partition", "Service", "Region", "Account", "Resource type", "Resource"].map((h) => <th key={h} className="px-3 py-1.5 font-medium">{h}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-border align-top">{"error" in r ? <td colSpan={6} className="px-3 py-2 text-bad">{r.arn}: {r.error}</td> : <><td className="px-3 py-2 font-mono">{r.partition}</td><td className="px-3 py-2 font-mono font-semibold text-accent">{r.service}</td><td className="px-3 py-2 font-mono">{r.region}</td><td className="px-3 py-2 font-mono">{r.account}</td><td className="px-3 py-2 font-mono">{r.resourceType}</td><td className="px-3 py-2 font-mono break-all">{r.resourceId}</td></>}</tr>)}</tbody>
          </table>
        </div>
      </Pane>
    </div>
  );
}

function S3() {
  const [bucket, setBucket] = useState("my-bucket");
  const [preset, setPreset] = useState("cloudfront");
  const [account, setAccount] = useState("123456789012");
  const [dist, setDist] = useState("E2ABCDEF123456");
  const [ips, setIps] = useState("203.0.113.0/24");
  const [prefix, setPrefix] = useState("public/");
  const [tls, setTls] = useState(true);
  const policy = useMemo(() => {
    const b = `arn:aws:s3:::${bucket}`;
    const st: unknown[] = [];
    if (preset === "public-read") st.push({ Sid: "PublicRead", Effect: "Allow", Principal: "*", Action: "s3:GetObject", Resource: `${b}/${prefix}*` });
    if (preset === "cloudfront") st.push({ Sid: "AllowCloudFrontOAC", Effect: "Allow", Principal: { Service: "cloudfront.amazonaws.com" }, Action: "s3:GetObject", Resource: `${b}/*`, Condition: { StringEquals: { "AWS:SourceArn": `arn:aws:cloudfront::${account}:distribution/${dist}` } } });
    if (preset === "account") st.push({ Sid: "CrossAccountRead", Effect: "Allow", Principal: { AWS: `arn:aws:iam::${account}:root` }, Action: ["s3:GetObject", "s3:ListBucket"], Resource: [b, `${b}/*`] });
    if (preset === "ip") st.push({ Sid: "DenyOutsideIPs", Effect: "Deny", Principal: "*", Action: "s3:*", Resource: [b, `${b}/*`], Condition: { NotIpAddress: { "aws:SourceIp": ips.split(/[\s,]+/).filter(Boolean) } } });
    if (preset === "alb-logs") st.push({ Sid: "AllowALBLogs", Effect: "Allow", Principal: { Service: "logdelivery.elasticloadbalancing.amazonaws.com" }, Action: "s3:PutObject", Resource: `${b}/AWSLogs/${account}/*` });
    if (tls) st.push({ Sid: "DenyInsecureTransport", Effect: "Deny", Principal: "*", Action: "s3:*", Resource: [b, `${b}/*`], Condition: { Bool: { "aws:SecureTransport": "false" } } });
    return JSON.stringify({ Version: "2012-10-17", Statement: st }, null, 2);
  }, [bucket, preset, account, dist, ips, prefix, tls]);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">
        <label className="block text-[12px] text-muted">Bucket<TextInput value={bucket} onChange={(e) => setBucket(e.target.value)} className="mt-1 w-full font-mono" /></label>
        <Select value={preset} onChange={setPreset} options={[["cloudfront", "Serve via CloudFront (OAC)"], ["public-read", "Public read (static website)"], ["account", "Read access for another AWS account"], ["ip", "Only allow certain IP ranges"], ["alb-logs", "Receive ALB / ELB access logs"]]} />
        {["cloudfront", "account", "alb-logs"].includes(preset) && <label className="block text-[12px] text-muted">AWS account ID<TextInput value={account} onChange={(e) => setAccount(e.target.value)} className="mt-1 w-full font-mono" /></label>}
        {preset === "cloudfront" && <label className="block text-[12px] text-muted">CloudFront distribution ID<TextInput value={dist} onChange={(e) => setDist(e.target.value)} className="mt-1 w-full font-mono" /></label>}
        {preset === "ip" && <label className="block text-[12px] text-muted">Allowed CIDRs<TextInput value={ips} onChange={(e) => setIps(e.target.value)} className="mt-1 w-full font-mono" /></label>}
        {preset === "public-read" && <label className="block text-[12px] text-muted">Only under prefix<TextInput value={prefix} onChange={(e) => setPrefix(e.target.value)} className="mt-1 w-full font-mono" /></label>}
        <Toggle checked={tls} onChange={setTls} label="Deny non-HTTPS requests" />
        {preset === "public-read" && <Status kind="info">You must also turn off “Block Public Access” for this bucket. Make sure nothing private is under this prefix.</Status>}
      </div>
      <Pane title="Bucket policy" actions={<CopyButton text={policy} />}><pre className="max-h-[560px] overflow-auto p-4 font-mono text-[12.5px]">{policy}</pre></Pane>
    </div>
  );
}

export default function Aws({ preset }: ToolProps) {
  const k = preset?.kind as string;
  return k === "arn" ? <Arn /> : k === "s3" ? <S3 /> : <Iam />;
}
