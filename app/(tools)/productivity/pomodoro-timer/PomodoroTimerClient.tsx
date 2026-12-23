"use client";

import { useState, useEffect, useCallback, useRef } from 'react';
import { usePomodoroStore } from '@/src/features/pomodoro-timer/store';
import { useSessionStore } from '@/src/store/useSessionStore';
import { SessionRestoredBanner } from '@/components/ui/SessionRestoredBanner';
import { ToolWorkspace } from '@/components/ui/ToolWorkspace';
import { m, AnimatePresence } from 'framer-motion';
import { Play, Pause, RotateCcw, Settings, Bell, Sparkles, Trophy, Coffee, Timer } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { sendNotification } from '@/src/lib/notifications';
import { logger } from '@/src/lib/logger';
import { PomodoroSettings } from './PomodoroSettings';
import { useFullscreenContext } from '@/src/contexts/FullscreenContext';

type PomodoroMode = 'focus' | 'break' | 'longBreak';

const playSound = () => {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const audioContext = new AudioCtx();
    const oscillator = audioContext.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(440, audioContext.currentTime);
    oscillator.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.5);
    setTimeout(() => {
      if (audioContext.state !== 'closed') {
        void audioContext.close().catch(() => {});
      }
    }, 700);
  } catch (e: unknown) {
    logger.warn("Could not play Pomodoro alarm sound", { error: e, toolId: "pomodoro-timer" });
  }
};

const formatTime = (seconds: number) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function PomodoroTimerClient() {
  const focusDuration = usePomodoroStore(state => state.focusDuration);
  const breakDuration = usePomodoroStore(state => state.breakDuration);
  const longBreakDuration = usePomodoroStore(state => state.longBreakDuration);
  const setDurations = usePomodoroStore(state => state.setDurations);
  const addSession = usePomodoroStore(state => state.addSession);
  const sessions = usePomodoroStore(state => state.sessions);

  const saveState = useSessionStore(state => state.saveState);
  const loadState = useSessionStore(state => state.loadState);
  const clearState = useSessionStore(state => state.clearState);
  const [showRestoredBanner, setShowRestoredBanner] = useState(false);

  const { displayMode, activeToolId } = useFullscreenContext();
  const isDashboard = displayMode === 'dashboard' && activeToolId === 'pomodoro-timer';

  const [mode, setMode] = useState<PomodoroMode>('focus');
  const [isActive, setIsActive] = useState(false);
  const [timeLeft, setTimeLeft] = useState(focusDuration * 60);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState<NotificationPermission | 'unsupported'>('default');
  
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const targetEndTimeRef = useRef<number | null>(null);
  const hasPausedRef = useRef(false);

  const durationForMode = (m: PomodoroMode) =>
    (m === 'focus' ? focusDuration : m === 'longBreak' ? longBreakDuration : breakDuration) * 60;

  const totalDuration = durationForMode(mode);

  const dailyCompleted = sessions.filter(s => 
    s.completed && 
    new Date(s.startTime).toDateString() === new Date().toDateString() &&
    s.type === 'focus'
  ).length;

  useEffect(() => {
    if ('Notification' in window) {
      setNotificationStatus(Notification.permission);
    } else {
      setNotificationStatus('unsupported');
    }
  }, []);

  useEffect(() => {
    const prevTitle = document.title;
    if (isActive) {
      const label = mode === 'focus' ? 'Focus' : mode === 'longBreak' ? 'Long Break' : 'Break';
      document.title = `${formatTime(timeLeft)} - ${label} | KaruviLab`;
    } else {
      document.title = 'Pomodoro Timer - KaruviLab';
    }
    return () => {
      document.title = prevTitle;
    };
  }, [timeLeft, isActive, mode]);

  useEffect(() => {
    const savedState = loadState<{ focus: number; break: number; longBreak: number }>('pomodoro-timer');
    if (
      savedState &&
      (savedState.focus !== 25 || savedState.break !== 5 || savedState.longBreak !== 15)
    ) {
      setDurations(savedState);
      setShowRestoredBanner(true);
    }
  }, [loadState, setDurations]);

  useEffect(() => {
    saveState('pomodoro-timer', { focus: focusDuration, break: breakDuration, longBreak: longBreakDuration });
  }, [focusDuration, breakDuration, longBreakDuration, saveState]);

  // Update timer duration ONLY when configuration/mode changes while not mid-pause
  useEffect(() => {
    if (!isActive && !hasPausedRef.current) {
      setTimeLeft(
        (mode === 'focus' ? focusDuration : mode === 'longBreak' ? longBreakDuration : breakDuration) * 60
      );
    }
  }, [focusDuration, breakDuration, longBreakDuration, mode, isActive]);

  const handleTimerEnd = useCallback(() => {
    playSound();
    const sessionType = mode === 'focus' ? 'focus' : 'break';
    addSession({ startTime: Date.now(), duration: totalDuration / 60, type: sessionType, completed: true });
    
    sendNotification(`Pomodoro: ${mode === 'focus' ? 'Focus' : mode === 'longBreak' ? 'Long Break' : 'Break'} session complete!`, {
      icon: '/icon.png'
    });

    const completedFocusCount = mode === 'focus' ? dailyCompleted + 1 : dailyCompleted;
    const nextMode: PomodoroMode =
      mode === 'focus'
        ? (completedFocusCount % 4 === 0 ? 'longBreak' : 'break')
        : 'focus';

    hasPausedRef.current = false;
    setMode(nextMode);
    setTimeLeft(
      (nextMode === 'focus' ? focusDuration : nextMode === 'longBreak' ? longBreakDuration : breakDuration) * 60
    );
    targetEndTimeRef.current = null;
    setIsActive(false);
  }, [mode, focusDuration, breakDuration, longBreakDuration, addSession, totalDuration, dailyCompleted]);

  useEffect(() => {
    if (isActive && targetEndTimeRef.current) {
      intervalRef.current = setInterval(() => {
        const remaining = Math.ceil((targetEndTimeRef.current! - Date.now()) / 1000);
        if (remaining <= 0) {
          setTimeLeft(0);
          handleTimerEnd();
        } else {
          setTimeLeft(remaining);
        }
      }, 1000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isActive, handleTimerEnd]);

  const toggleTimer = () => {
    if (!isActive) {
      hasPausedRef.current = false;
      targetEndTimeRef.current = Date.now() + timeLeft * 1000;
      setIsActive(true);
    } else {
      hasPausedRef.current = true;
      if (targetEndTimeRef.current) {
        setTimeLeft(Math.max(0, Math.ceil((targetEndTimeRef.current - Date.now()) / 1000)));
      }
      targetEndTimeRef.current = null;
      setIsActive(false);
    }
  };

  const resetTimer = () => {
    hasPausedRef.current = false;
    setIsActive(false);
    targetEndTimeRef.current = null;
    setTimeLeft(durationForMode(mode));
  };

  const switchMode = (newMode: PomodoroMode) => {
    hasPausedRef.current = false;
    setIsActive(false);
    targetEndTimeRef.current = null;
    setMode(newMode);
    setTimeLeft(durationForMode(newMode));
  };
  
  const requestNotificationPermission = async () => {
    if ('Notification' in window && Notification.permission !== 'granted') {
      const permission = await Notification.requestPermission();
      setNotificationStatus(permission);
    }
  };

  const handleClearSession = () => {
    hasPausedRef.current = false;
    clearState('pomodoro-timer');
    setDurations({ focus: 25, break: 5, longBreak: 15 });
    setShowRestoredBanner(false);
  };

  const progress = totalDuration > 0 ? timeLeft / totalDuration : 0;

  if (isDashboard) {
    return (
      <div className={cn("h-full w-full flex flex-col items-center justify-center relative overflow-hidden transition-colors duration-1000", mode === 'focus' ? "bg-surface text-text" : "bg-primary/20 text-text")}>
        <div className="flex flex-col items-center justify-center w-full max-w-7xl px-8 flex-1">
          <p className="text-7xl sm:text-9xl md:text-[11rem] font-black font-mono tabular-nums tracking-tighter">
            {formatTime(timeLeft)}
          </p>
          <div className="flex items-center gap-6 mt-8 scale-125">
            <button
              type="button"
              onClick={resetTimer}
              aria-label="Reset timer"
              className="w-16 h-16 rounded-full flex items-center justify-center border-4 border-border text-text hover:border-primary transition-all focus:outline-none"
              title="Reset Timer"
            >
              <RotateCcw className="w-6 h-6" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={toggleTimer}
              aria-label={isActive ? "Pause timer" : "Start timer"}
              className={cn(
                "w-24 h-24 rounded-full flex items-center justify-center transition-all focus:outline-none text-white shadow-2xl",
                isActive 
                  ? "bg-error hover:bg-error/90 shadow-error/20" 
                  : "bg-success hover:bg-success/90 shadow-success/20 pl-2"
              )}
              title={isActive ? "Pause" : "Start"}
            >
              {isActive ? <Pause className="w-10 h-10 fill-current" aria-hidden="true" /> : <Play className="w-12 h-12 fill-current" aria-hidden="true" />}
            </button>
            <div className="w-24 flex items-center justify-center opacity-70 font-bold uppercase tracking-widest text-xs">
              {mode === 'longBreak' ? 'Long Break' : mode}
            </div>
          </div>
        </div>

        <div className="absolute bottom-6 left-6 right-6 flex items-center justify-between opacity-30 text-sm font-bold uppercase tracking-widest border-t-2 border-current pt-4">
          <div className="flex items-center gap-2">
            <Timer className="w-4 h-4" />
            Pomodoro Focus Active
          </div>
          <div>Esc to Exit Full Screen</div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full">
      <SessionRestoredBanner 
        isVisible={showRestoredBanner}
        onClear={handleClearSession}
        onDismiss={() => setShowRestoredBanner(false)}
      />

      <ToolWorkspace
        layout="stacked"
        tabs={{
          options: [
            { id: 'focus' as const, label: 'Focus', icon: <Sparkles size={14} /> },
            { id: 'break' as const, label: 'Short Break', icon: <Coffee size={14} /> },
            { id: 'longBreak' as const, label: 'Long Break', icon: <Timer size={14} /> },
          ],
          activeId: mode,
          onChange: (id) => switchMode(id as PomodoroMode),
        }}
        input={
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-warning/10 flex items-center justify-center text-warning">
                <Trophy size={20} />
              </div>
              <div>
                <p className="text-tiny font-bold uppercase tracking-widest-sm text-text-muted">Today&apos;s Focus</p>
                <p className="text-sm font-black text-text">{dailyCompleted} Sessions</p>
              </div>
            </div>

            <div className="h-8 w-px bg-border/50 mx-2" />

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                <Sparkles size={20} />
              </div>
              <div>
                <p className="text-tiny font-bold uppercase tracking-widest-sm text-text-muted">Cycle Streak</p>
                <p className="text-sm font-black text-text">{dailyCompleted % 4} / 4 Pomos</p>
              </div>
            </div>
          </div>
        }
        output={
          <div className="flex items-center justify-center py-4">
            <div className="relative group">
              <AnimatePresence>
                {isActive && (
                  <m.div
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1.08 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    className="absolute inset-0 bg-primary/20 blur-3xl rounded-full z-behind"
                    transition={{ repeat: Infinity, repeatType: "reverse", duration: 2 }}
                  />
                )}
              </AnimatePresence>

              <div className="relative w-72 md:w-80 aspect-square rounded-full flex items-center justify-center bg-surface border border-border/50 shadow-surface-4 transition-all group-hover:border-primary/30">
                <svg className="absolute inset-0 w-full h-full transform -rotate-90 p-4" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="48"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    fill="transparent"
                    className="text-border"
                  />
                  <m.circle
                    cx="50"
                    cy="50"
                    r="48"
                    stroke="currentColor"
                    className="text-primary"
                    strokeWidth="2.5"
                    strokeDasharray="301.6"
                    initial={{ strokeDashoffset: 0 }}
                    animate={{ strokeDashoffset: 301.6 * (1 - progress) }}
                    transition={{ duration: 0.4, ease: "linear" }}
                    fill="transparent"
                    strokeLinecap="round"
                  />
                </svg>
                <div className="text-center z-content">
                  <p className="text-6xl md:text-7xl font-black font-mono tabular-nums tracking-tighter text-text">
                    {formatTime(timeLeft)}
                  </p>
                  <p className="text-tiny font-bold uppercase tracking-widest text-text-muted mt-2">
                    {isActive ? 'Keep Going' : hasPausedRef.current ? 'Paused' : 'Ready?'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        }
        optionsPanel={
          <div className="flex items-center justify-center gap-8">
            <m.button
              type="button"
              whileHover={{ scale: 1.1, rotate: -30 }}
              whileTap={{ scale: 0.9 }}
              onClick={resetTimer}
              title="Reset Timer"
              aria-label="Reset Pomodoro timer"
              className="min-w-14 min-h-14 p-5 rounded-3xl bg-surface border border-border hover:border-primary/30 hover:text-primary transition-all shadow-sm flex items-center justify-center"
            >
              <RotateCcw className="w-6 h-6" aria-hidden="true" />
            </m.button>
            
            <m.button
              type="button"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={toggleTimer}
              aria-label={isActive ? "Pause Pomodoro timer" : "Start Pomodoro timer"}
              className="w-28 h-28 rounded-5xl bg-primary text-white flex items-center justify-center shadow-2xl shadow-primary/40 hover:bg-primary/90 transition-all border-4 border-border"
            >
              {isActive ? <Pause className="w-12 h-12" aria-hidden="true" /> : <Play className="w-12 h-12 ml-1" aria-hidden="true" />}
            </m.button>

            <m.button
              type="button"
              whileHover={{ scale: 1.1, rotate: 30 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => setIsSettingsOpen(true)}
              title="Settings"
              aria-label="Open Pomodoro settings"
              className="min-w-14 min-h-14 p-5 rounded-3xl bg-surface border border-border hover:border-primary/30 hover:text-primary transition-all shadow-sm flex items-center justify-center"
            >
              <Settings className="w-6 h-6" aria-hidden="true" />
            </m.button>
          </div>
        }
        infoPanel={
          <div className="flex flex-col items-center gap-4">
            {notificationStatus !== 'granted' && notificationStatus !== 'unsupported' && notificationStatus !== 'denied' && (
              <button
                type="button"
                onClick={() => void requestNotificationPermission()}
                className="min-h-11 flex items-center gap-2 px-6 py-3 bg-primary/5 border border-primary/10 rounded-2xl text-tiny font-bold uppercase tracking-widest-sm text-primary hover:bg-primary/10 transition-all"
              >
                <Bell className="w-4 h-4" /> Enable Alerts
              </button>
            )}
            
            {notificationStatus === 'denied' && (
              <p className="text-xs text-error font-bold uppercase tracking-widest text-center max-w-sm" role="alert">
                ⚠️ Web Notifications are blocked. You will only hear an audio alert when the timer finishes.
              </p>
            )}
            
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-surface/30 border border-border/50">
              <div className="w-2 h-2 rounded-full bg-success motion-safe:animate-pulse" />
              <span className="text-xs font-medium text-text-muted">Sessions &amp; durations saved locally · Long Break triggers every 4 sessions</span>
            </div>
          </div>
        }
      />

      <PomodoroSettings isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
    </div>
  );
}
