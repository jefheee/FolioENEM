"use client";

import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";

type Preset = "25/5" | "50/10" | "livre";

const PRESET_SECONDS: Record<Preset, number> = {
  "25/5": 25 * 60,
  "50/10": 50 * 60,
  livre: 0,
};

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function PomodoroWidget() {
  const [preset, setPreset] = useState<Preset>("25/5");
  const [seconds, setSeconds] = useState(PRESET_SECONDS["25/5"]);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSeconds((prev) => {
        if (preset === "livre") return prev + 1;
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, preset]);

  const switchPreset = (next: Preset) => {
    setRunning(false);
    setPreset(next);
    setSeconds(PRESET_SECONDS[next]);
  };

  return (
    <div className="hidden md:flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-mono">
      <Timer className="w-3.5 h-3.5 text-muted-foreground" />
      <span className="tabular-nums min-w-[44px] text-center">{formatTime(seconds)}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-6 w-6"
        onClick={() => setRunning((r) => !r)}
        title={running ? "Pausar" : "Iniciar"}
      >
        {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-6 w-6"
        onClick={() => {
          setRunning(false);
          setSeconds(PRESET_SECONDS[preset]);
        }}
        title="Reiniciar"
      >
        <RotateCcw className="w-3 h-3" />
      </Button>
      <select
        aria-label="Modo do timer"
        value={preset}
        onChange={(e) => switchPreset(e.target.value as Preset)}
        className="bg-transparent text-[11px] text-muted-foreground focus:outline-none cursor-pointer"
      >
        <option value="25/5" className="bg-card text-foreground">25/5</option>
        <option value="50/10" className="bg-card text-foreground">50/10</option>
        <option value="livre" className="bg-card text-foreground">Livre</option>
      </select>
    </div>
  );
}
