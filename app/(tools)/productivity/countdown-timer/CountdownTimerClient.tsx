"use client";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Play, Timer, Settings2, BellRing, Pause, RotateCcw } from "lucide-react";
import * as Popover from '@radix-ui/react-popover';
import { cn } from "@/src/lib/utils";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { useFullscreenContext } from "@/src/contexts/FullscreenContext";
import { useCountdownTimerStore } from "@/src/features/countdown-timer/store";
import { sendNotification } from "@/src/lib/notifications";
import { logger } from "@/src/lib/logger";

function playAlarmBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, ctx.currentTime + i * 0.5);
      osc.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + i * 0.5 + 0.3);
      
      gain.gain.setValueAtTime(1, ctx.currentTime + i * 0.5);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + i * 0.5 + 0.3);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(ctx.currentTime + i * 0.5);
      osc.stop(ctx.currentTime + i * 0.5 + 0.3);
    }

    setTimeout(() => {
      if (ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    }, 1800);
  } catch (e: unknown) {
    logger.warn("Audio alarm play failed", { error: e, toolId: "countdown-timer" });
  }
}

export default function CountdownTimerClient() {
  const { displayMode, activeToolId } = useFullscreenContext();
  const isDashboard = displayMode === 'dashboard' && activeToolId === 'countdown-timer';
  
  const settings = useCountdownTimerStore(state => state.settings);
  const updateSettings = useCountdownTimerStore(state => state.updateSettings);

  const [inputH, setInputH] = useState("00");
  const [inputM, setInputM] = useState("05");
  const [inputS, setInputS] = useState("00");
  
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  
  const [targetTime, setTargetTime] = useState<number | null>(null);
  const [remainingTime, setRemainingTime] = useState(0);
  const [notificationStatus, setNotificationStatus] = useState<NotificationPermission | 'unsupported'>('default');
  
  const requestRef = useRef<number | null>(null);
  const bgTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alarmPlayedRef = useRef(false);
  const soundEnabledRef = useRef(settings.soundEnabled);
  soundEnabledRef.current = settings.soundEnabled;

  const totalInputMs = (parseInt(inputH || "0", 10) * 3600 + parseInt(inputM || "0", 10) * 60 + parseInt(inputS || "0", 10)) * 1000;

  const triggerFinish = useCallback(() => {
    setRemainingTime(0);
    setIsRunning(false);
    setIsFinished(true);
    if (requestRef.current !== null) {
      cancelAnimationFrame(requestRef.current);
      requestRef.current = null;
    }
    if (bgTimeoutRef.current !== null) {
      clearTimeout(bgTimeoutRef.current);
      bgTimeoutRef.current = null;
    }
    if (!alarmPlayedRef.current) {
      alarmPlayedRef.current = true;
      if (soundEnabledRef.current) playAlarmBeep();
      sendNotification("Timer Finished", { body: "Your countdown timer has ended!", icon: "/icon.png" });
    }
  }, []);

  useEffect(() => {
    if ('Notification' in window) {
      setNotificationStatus(Notification.permission);
    } else {
      setNotificationStatus('unsupported');
    }
  }, []);

  useEffect(() => {
    if (!isRunning || isPaused || targetTime === null) {
      if (requestRef.current !== null) {
        cancelAnimationFrame(requestRef.current);
        requestRef.current = null;
      }
      if (bgTimeoutRef.current !== null) {
        clearTimeout(bgTimeoutRef.current);
        bgTimeoutRef.current = null;
      }
      return;
    }

    const msLeft = Math.max(0, targetTime - performance.now());
    bgTimeoutRef.current = setTimeout(() => {
      triggerFinish();
    }, msLeft);

    const step = () => {
      const timeLeft = Math.max(0, targetTime - performance.now());
      setRemainingTime(timeLeft);
      if (timeLeft <= 0) {
        triggerFinish();
        return;
      }
      requestRef.current = requestAnimationFrame(step);
    };

    requestRef.current = requestAnimationFrame(step);

    return () => {
      if (requestRef.current !== null) {
        cancelAnimationFrame(requestRef.current);
        requestRef.current = null;
      }
      if (bgTimeoutRef.current !== null) {
        clearTimeout(bgTimeoutRef.current);
        bgTimeoutRef.current = null;
      }
    };
  }, [isRunning, isPaused, targetTime, triggerFinish]);

  const handleStart = async () => {
    const startMs = remainingTime > 0 ? remainingTime : totalInputMs;
    if (startMs <= 0) return;
    if ("Notification" in window && Notification.permission === "default") {
      try {
        const permission = await Notification.requestPermission();
        setNotificationStatus(permission);
      } catch { /* ignore */ }
    }
    alarmPlayedRef.current = false;
    setTargetTime(performance.now() + startMs);
    setRemainingTime(startMs);
    setIsRunning(true);
    setIsPaused(false);
    setIsFinished(false);
  };

  const handlePause = () => {
    if (targetTime !== null) {
      setRemainingTime(Math.max(0, targetTime - performance.now()));
    }
    setIsPaused(true);
    setIsRunning(false);
  };

  const handleReset = () => {
    setIsRunning(false);
    setIsPaused(false);
    setIsFinished(false);
    setRemainingTime(0);
    setTargetTime(null);
    alarmPlayedRef.current = false;
  };

  const handleStopAlarm = () => {
    setIsFinished(false);
    handleReset();
  };

  const displayString = useMemo(() => {
    const timeToFormat = isRunning || isPaused || isFinished ? remainingTime : totalInputMs;
    const ms = Math.floor((timeToFormat % 1000) / 10);
    const totalSecs = Math.floor(timeToFormat / 1000);
    const secs = totalSecs % 60;
    const mins = Math.floor(totalSecs / 60) % 60;
    const hrs = Math.floor(totalSecs / 3600);

    const pad = (n: number) => String(n).padStart(2, "0");
    const base = `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    return settings.showMilliseconds ? `${base}.${pad(ms)}` : base;
  }, [remainingTime, totalInputMs, isRunning, isPaused, isFinished, settings.showMilliseconds]);

  useEffect(() => {
    const prevTitle = document.title;
    if (isRunning || isPaused || isFinished) {
      document.title = `${displayString} - Timer | KaruviLab`;
    } else {
      document.title = 'Countdown Timer - KaruviLab';
    }
    return () => {
      document.title = prevTitle;
    };
  }, [displayString, isRunning, isPaused, isFinished]);

  const textSize = isDashboard ? {
    small: 'text-4xl md:text-6xl',
    medium: 'text-6xl md:text-8xl',
    large: 'text-7xl md:text-9xl',
    huge: 'text-8xl md:text-[11rem]'
  }[settings.clockSize] || 'text-7xl md:text-9xl' : 'text-6xl md:text-8xl';

  const renderMainClock = () => (
    <div className={cn(
      "font-mono font-black tabular-nums tracking-tighter text-center transition-colors",
      textSize,
      isFinished ? "text-error motion-safe:animate-pulse" : ""
    )}>
      {displayString}
    </div>
  );

  const handleInputChange = (setter: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.replace(/[^0-9]/g, '');
    if (val.length > 2) val = val.slice(-2);
    setter(val);
  };

  const renderInputScreen = () => (
    <div className={cn("flex flex-col items-center justify-center gap-6", isDashboard ? "scale-110 md:scale-125" : "")}>
      <div className="flex flex-col items-center gap-2 mb-2">
        <p className="text-sm font-bold text-text-muted uppercase tracking-widest">Custom Timer</p>
        <div className="flex items-center gap-4 text-5xl md:text-7xl font-mono font-black">
          <div className="flex flex-col items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              aria-label="Hours"
              value={inputH}
              onChange={handleInputChange(setInputH)}
              onFocus={(e) => e.target.select()}
              className="w-20 md:w-24 text-center bg-transparent border-b-4 border-border focus:border-primary outline-none transition-colors py-2"
              placeholder="00"
            />
            <span className="text-xs md:text-sm font-bold text-text-muted uppercase tracking-widest">Hours</span>
          </div>
          <span className="mb-6 md:mb-8">:</span>
          <div className="flex flex-col items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              aria-label="Minutes"
              value={inputM}
              onChange={handleInputChange(setInputM)}
              onFocus={(e) => e.target.select()}
              className="w-20 md:w-24 text-center bg-transparent border-b-4 border-border focus:border-primary outline-none transition-colors py-2"
              placeholder="00"
            />
            <span className="text-xs md:text-sm font-bold text-text-muted uppercase tracking-widest">Mins</span>
          </div>
          <span className="mb-6 md:mb-8">:</span>
          <div className="flex flex-col items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              aria-label="Seconds"
              value={inputS}
              onChange={handleInputChange(setInputS)}
              onFocus={(e) => e.target.select()}
              className="w-20 md:w-24 text-center bg-transparent border-b-4 border-border focus:border-primary outline-none transition-colors py-2"
              placeholder="00"
            />
            <span className="text-xs md:text-sm font-bold text-text-muted uppercase tracking-widest">Secs</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 max-w-sm mb-4">
        {[
          { label: '1m', h: '00', m: '01', s: '00' },
          { label: '3m', h: '00', m: '03', s: '00' },
          { label: '5m', h: '00', m: '05', s: '00' },
          { label: '10m', h: '00', m: '10', s: '00' },
          { label: '15m', h: '00', m: '15', s: '00' },
          { label: '30m', h: '00', m: '30', s: '00' },
          { label: '1h', h: '01', m: '00', s: '00' },
        ].map(preset => (
          <button
            key={preset.label}
            type="button"
            onClick={() => {
              setInputH(preset.h);
              setInputM(preset.m);
              setInputS(preset.s);
            }}
            className="min-h-11 px-3.5 py-2 rounded-lg bg-surface-elevated hover:bg-bg border border-border text-xs font-bold transition-all focus:ring-2 focus:ring-primary"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => void handleStart()}
        disabled={totalInputMs <= 0}
        className="min-h-12 px-10 py-3 md:px-12 md:py-4 bg-primary hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black text-lg md:text-xl rounded-full tracking-widest uppercase flex items-center gap-3 shadow-xl shadow-primary/20 transition-all active:scale-95"
      >
        <Play className="w-5 h-5 md:w-6 md:h-6 fill-current" aria-hidden="true" />
        Start Timer
      </button>
    </div>
  );

  const renderControls = () => {
    if (isFinished) {
      return (
        <div className={cn("flex items-center justify-center gap-6", isDashboard ? "mt-12 scale-125" : "mt-8")}>
          <button
            type="button"
            onClick={handleStopAlarm}
            className="min-h-12 px-8 py-4 rounded-full flex items-center justify-center gap-3 transition-all focus:outline-none focus:ring-4 active:scale-95 text-white shadow-2xl bg-error hover:bg-error/90 focus:ring-error/30 shadow-error/20 font-black uppercase tracking-widest text-lg"
          >
            <BellRing className="w-6 h-6 motion-safe:animate-bounce" aria-hidden="true" />
            Stop Alarm
          </button>
        </div>
      );
    }

    return (
      <div className={cn("flex items-center justify-center gap-6", isDashboard ? "mt-12 scale-125" : "mt-8")}>
        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset timer"
          className="w-20 h-20 rounded-full flex items-center justify-center border-4 transition-all focus:outline-none focus:ring-4 focus:ring-primary/30 active:scale-95 border-text-4 text-text-3 hover:border-text-3"
          title="Reset"
        >
          <RotateCcw className="w-8 h-8" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={isPaused ? () => void handleStart() : handlePause}
          aria-label={isPaused ? "Resume timer" : "Pause timer"}
          className={cn(
            "w-24 h-24 rounded-full flex items-center justify-center transition-all focus:outline-none focus:ring-4 active:scale-95 text-white shadow-2xl",
            isPaused 
              ? "bg-success hover:bg-success/90 focus:ring-success/30 shadow-success/20 pl-2"
              : "bg-warning hover:bg-warning/90 focus:ring-warning/30 shadow-warning/20" 
          )}
          title={isPaused ? "Resume" : "Pause"}
        >
          {isPaused ? <Play className="w-12 h-12 fill-current" aria-hidden="true" /> : <Pause className="w-10 h-10 fill-current" aria-hidden="true" />}
        </button>
      </div>
    );
  };

  const renderSettingsPopover = () => (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label="Timer settings"
          title="Timer settings"
          className={cn("min-w-11 min-h-11 p-3 rounded-xl backdrop-blur-md transition-colors border flex items-center justify-center", 
            isDashboard ? "bg-surface-elevated/20 hover:bg-surface-elevated/40 border-border/10" : "bg-surface hover:bg-surface-elevated border-border"
          )}
        >
          <Settings2 className="w-6 h-6 opacity-60 hover:opacity-100" aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content sideOffset={8} align="end" className="w-80 bg-surface border border-border shadow-2xl rounded-2xl p-4 z-popover">
          <h3 className="font-bold text-sm uppercase tracking-widest text-text-muted mb-4">Settings</h3>
          
          <div className="space-y-4">
            {isDashboard && (
              <div className="space-y-2">
                <label htmlFor="cd-dash-theme" className="text-xs font-bold text-text-3 block">Theme (Dashboard)</label>
                <select
                  id="cd-dash-theme"
                  value={settings.dashboardTheme}
                  onChange={e => updateSettings({ dashboardTheme: e.target.value as "dark" | "amoled" | "light" | "matrix" })}
                  className="w-full min-h-11 bg-surface-elevated border border-border rounded-lg p-2 text-sm outline-none"
                >
                  <option value="dark">Dark (Default)</option>
                  <option value="amoled">Surface Dark</option>
                  <option value="light">Light Mode</option>
                  <option value="matrix">Terminal Green</option>
                </select>
              </div>
            )}

            {isDashboard && (
              <div className="space-y-2">
                <span className="text-xs font-bold text-text-3 block">Clock Size</span>
                <div className="flex gap-2" role="group" aria-label="Dashboard clock size">
                  {(['small', 'medium', 'large', 'huge'] as const).map(size => (
                    <button
                      key={size}
                      type="button"
                      aria-pressed={settings.clockSize === size}
                      onClick={() => updateSettings({ clockSize: size })}
                      className={cn("min-h-11 flex-1 py-1.5 rounded text-xs font-bold capitalize transition-colors", settings.clockSize === size ? "bg-primary text-white" : "bg-surface-elevated text-text-muted hover:text-text")}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-border">
              <label className="flex items-center justify-between cursor-pointer min-h-11">
                <span className="text-sm font-medium">Show Milliseconds</span>
                <input type="checkbox" checked={settings.showMilliseconds} onChange={e => updateSettings({ showMilliseconds: e.target.checked })} className="accent-primary" />
              </label>
              <label className="flex items-center justify-between cursor-pointer min-h-11">
                <span className="text-sm font-medium">Play Alarm Sound</span>
                <input type="checkbox" checked={settings.soundEnabled} onChange={e => updateSettings({ soundEnabled: e.target.checked })} className="accent-primary" />
              </label>
            </div>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );

  const bgClasses = isDashboard ? {
    dark: 'bg-bg text-text',
    light: 'bg-light-bg text-light-text',
    amoled: 'bg-surface text-text',
    blue: 'bg-primary/20 text-text',
    matrix: 'bg-surface text-success',
  }[settings.dashboardTheme] || 'bg-bg text-text' : '';

  if (isDashboard) {
    return (
      <div className={cn("h-full w-full flex flex-col items-center justify-center relative overflow-hidden", bgClasses)}>
        <div className="absolute top-6 right-6 z-modal">
          {renderSettingsPopover()}
        </div>
        
        <div className="flex flex-col items-center justify-center w-full max-w-7xl px-8 flex-1">
          {!isRunning && !isPaused && !isFinished ? (
            renderInputScreen()
          ) : (
            <>
              {renderMainClock()}
              {renderControls()}
            </>
          )}
        </div>

        <div className="absolute bottom-6 left-6 right-6 flex items-center justify-between opacity-30 text-sm font-bold uppercase tracking-widest border-t-2 border-current pt-4">
          <div className="flex items-center gap-2">
            <Timer className="w-4 h-4" />
            High Precision Active
          </div>
          <div>Esc to Exit Full Screen</div>
        </div>
      </div>
    );
  }

  return (
    <ToolWorkspace
      layout="stacked"
      input={
        <div className="w-full flex flex-col items-center justify-center overflow-hidden relative min-h-96 py-8">
          {!isRunning && !isPaused && !isFinished ? (
            renderInputScreen()
          ) : (
            <>
              {renderMainClock()}
              {renderControls()}
            </>
          )}
        </div>
      }
      optionsPanel={
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-8">
          <label className="flex items-center gap-3 cursor-pointer min-h-11">
            <input type="checkbox" checked={settings.showMilliseconds} onChange={e => updateSettings({ showMilliseconds: e.target.checked })} className="w-4 h-4 accent-primary" />
            <span className="text-sm font-medium">Show Milliseconds</span>
          </label>
          <label className="flex items-center gap-3 cursor-pointer min-h-11">
            <input type="checkbox" checked={settings.soundEnabled} onChange={e => updateSettings({ soundEnabled: e.target.checked })} className="w-4 h-4 accent-primary" />
            <span className="text-sm font-medium">Play Alarm Sound</span>
          </label>
        </div>
      }
      infoPanel={
        notificationStatus === 'denied' ? (
          <p className="text-xs text-error font-bold uppercase tracking-widest text-center mt-4" role="alert">
            ⚠️ Web Notifications are blocked. You will only hear an audio alert when the timer finishes.
          </p>
        ) : undefined
      }
    />
  );
}
