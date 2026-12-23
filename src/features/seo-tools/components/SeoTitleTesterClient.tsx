"use client";
import { useState, useMemo } from "react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";

const POWER_WORDS = ["amazing","best","free","new","now","proven","ultimate","complete","essential","incredible","powerful","instant","guaranteed","exclusive","secret","insider","remarkable","surprising","outstanding","phenomenal","revolutionary","breakthrough"];
const POSITIVE_WORDS = ["great","good","best","top","better","amazing","excellent","wonderful","brilliant","perfect","awesome","fantastic","love","easy","simple","fast","quick","powerful","ultimate","leading","effective","proven","trusted","reliable","smart","beautiful","fun","incredible","outstanding","rewarding","helpful","comprehensive","expert","premium","superior","innovative"];
const NEGATIVE_WORDS = ["bad","worst","never","stop","avoid","mistakes","errors","fail","wrong","danger","warning","risk","problem","issue","difficult","hard","struggle","pain","trouble","break"];

interface Criterion {
  id: string;
  label: string;
  pass: boolean | "warn";
  note: string;
  points: number;
}

function analyzeTitle(title: string): { score: number; criteria: Criterion[] } {
  const len = title.length;
  const words = title.toLowerCase().split(/\s+/).filter(Boolean);
  const firstWord = words[0] || "";
  const hasPowerWord = POWER_WORDS.some(pw => title.toLowerCase().includes(pw));
  const hasNumber = /\d/.test(title);
  const posCount = POSITIVE_WORDS.filter(w => title.toLowerCase().includes(w)).length;
  const negCount = NEGATIVE_WORDS.filter(w => title.toLowerCase().includes(w)).length;

  let lengthPass: boolean | "warn";
  let lengthNote: string;
  let lengthPoints: number;
  if (len >= 50 && len <= 60) { lengthPass = true; lengthNote = `${len} chars — perfect length (50–60).`; lengthPoints = 25; }
  else if ((len >= 40 && len < 50) || (len > 60 && len <= 70)) { lengthPass = "warn"; lengthNote = `${len} chars — acceptable but not ideal. Aim for 50–60.`; lengthPoints = 12; }
  else if (len === 0) { lengthPass = false; lengthNote = "Title is empty."; lengthPoints = 0; }
  else if (len < 40) { lengthPass = false; lengthNote = `${len} chars — too short. Aim for 50–60 characters.`; lengthPoints = 5; }
  else { lengthPass = false; lengthNote = `${len} chars — too long. May be truncated in search results.`; lengthPoints = 5; }

  let emotionPass: boolean | "warn";
  let emotionNote: string;
  let emotionPoints: number;
  if (posCount > 0) { emotionPass = true; emotionNote = `Positive emotional tone detected (${posCount} word${posCount > 1 ? "s" : ""}).`; emotionPoints = 15; }
  else if (negCount > 0) { emotionPass = "warn"; emotionNote = "Negative tone — can work for click-bait but use carefully."; emotionPoints = 10; }
  else { emotionPass = false; emotionNote = "No emotional words detected. Adding one could boost CTR."; emotionPoints = 0; }

  const criteria: Criterion[] = [
    {
      id: "length",
      label: "Title Length (50–60 chars)",
      pass: lengthPass,
      note: lengthNote,
      points: lengthPoints,
    },
    {
      id: "keyword",
      label: "Keyword at Start",
      pass: words.length > 0 && firstWord.length > 3,
      note: words.length > 0 && firstWord.length > 3
        ? `Starts with "${firstWord}" — good keyword placement.`
        : "Consider starting with your primary keyword.",
      points: 20,
    },
    {
      id: "power",
      label: "Power Word",
      pass: hasPowerWord,
      note: hasPowerWord ? "Contains a power word — great for CTR!" : `No power words found. Try: ${POWER_WORDS.slice(0, 5).join(", ")}, etc.`,
      points: hasPowerWord ? 20 : 0,
    },
    {
      id: "number",
      label: "Contains Number",
      pass: hasNumber,
      note: hasNumber ? "Numbers improve click-through rates." : "Adding a number (e.g. '7 Ways to…') often boosts CTR.",
      points: hasNumber ? 10 : 0,
    },
    {
      id: "emotion",
      label: "Emotional Appeal",
      pass: emotionPass,
      note: emotionNote,
      points: emotionPoints,
    },
  ];

  const maxPoints = criteria.reduce((sum, c) => sum + (c.id === "length" ? 25 : c.id === "keyword" ? 20 : c.id === "power" ? 20 : c.id === "number" ? 10 : 15), 0);
  const earned = criteria.reduce((sum, c) => sum + c.points, 0);
  const score = Math.round((earned / maxPoints) * 100);

  return { score: Math.min(100, score), criteria };
}

export default function SeoTitleTesterClient() {
  const [title, setTitle] = useState("");

  const { score, criteria } = useMemo(() => analyzeTitle(title), [title]);

  const scoreColor = score >= 70 ? "text-success" : score >= 40 ? "text-warn" : "text-error";
  const scoreBg = score >= 70 ? "bg-success" : score >= 40 ? "bg-warn" : "bg-error";

  const passIcon = (pass: boolean | "warn") =>
    pass === true ? "✓" : pass === "warn" ? "⚠" : "✗";
  const passColor = (pass: boolean | "warn") =>
    pass === true ? "text-success" : pass === "warn" ? "text-warn" : "text-error";

  return (
    <ToolWorkspace
      layout="split"
      input={
        <div className="space-y-2">
          <ToolInput
            label="Your Title"
            value={title}
            onChange={setTitle}
            placeholder="Enter your SEO title here..."
          />
          <div className="flex items-center justify-between text-xs text-text-4 px-1">
            <span>{title.length} characters</span>
            <span className={title.length > 60 ? "text-error" : title.length > 50 ? "text-success" : "text-text-4"}>
              {title.length < 50 ? `${50 - title.length} more to ideal` : title.length <= 60 ? "Perfect length!" : `${title.length - 60} over limit`}
            </span>
          </div>
        </div>
      }
      optionsPanel={
        <div>
          <h2 className="font-bold text-text-2 text-sm uppercase tracking-wider mb-2">Google Preview</h2>
          <p className="text-xs text-text-4 mb-4">~600px width container with title truncation at 60 chars</p>
          <div className="bg-bg border border-border rounded-xl p-5 max-w-full mb-4">
            <p className="text-primary text-xl font-medium overflow-hidden text-ellipsis whitespace-nowrap max-w-full">
              {title || "Your Title Here"}
            </p>
            <p className="text-success text-sm mt-0.5">https://example.com › page-url</p>
            <p className="text-text-3 text-sm mt-1 line-clamp-2">
              Your meta description will appear here. Keep it between 120–160 characters for best results.
            </p>
          </div>
          <div className="text-xs text-text-4 space-y-1">
            <p>Title length: <strong className={title.length > 60 ? "text-error" : "text-success"}>{title.length} chars</strong></p>
            {title.length > 60 && (
              <p className="text-error">Truncated version: <strong>"{title.slice(0, 60)}…"</strong></p>
            )}
          </div>
        </div>
      }
      output={
        title ? (
          <div className="space-y-6">
            <h2 className="font-bold text-text-2 text-sm uppercase tracking-wider mb-2">SEO Score</h2>
            <div className="flex items-center gap-6">
              <div className={`text-6xl font-black ${scoreColor}`}>{score}</div>
              <div>
                <p className="font-bold text-lg">{score >= 70 ? "Great!" : score >= 40 ? "Needs Work" : "Poor"}</p>
                <p className="text-sm text-text-3">out of 100</p>
              </div>
            </div>

            {/* Progress bar */}
            <div className="w-full bg-bg rounded-full h-3 overflow-hidden">
              <div
                className={`h-3 w-full origin-left rounded-full transition-transform duration-500 ${scoreBg}`}
                style={{ transform: `scaleX(${Math.max(0, Math.min(100, score)) / 100})` }}
              />
            </div>

            <div className="space-y-3 pt-2">
              {criteria.map(c => (
                <div key={c.id} className="flex items-start gap-3">
                  <span className={`text-base font-bold flex-shrink-0 mt-0.5 ${passColor(c.pass)}`}>{passIcon(c.pass)}</span>
                  <div>
                    <p className="text-sm font-semibold">{c.label}</p>
                    <p className="text-xs text-text-3 mt-0.5">{c.note}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-center text-text-4 min-h-[200px]">
            Type a title to see your SEO score.
          </div>
        )
      }
    />
  );
}
