"use client";

import { useState, useMemo, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { MetricCard } from "@/components/ui/MetricCard";
import { HybridDateInput } from "@/components/ui/HybridDateInput";
import { useUrlState } from "@/src/hooks/useUrlState";
import { ShareButton } from "@/components/ui/ShareButton";
import { SharedResultBanner } from "@/components/ui/SharedResultBanner";
import { QRModal } from "@/components/ui/QRModal";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { 
  RotateCcw, 
  Users, 
  Sparkles, 
  Clock, 
  Globe, 
  HeartPulse, 
  SlidersHorizontal, 
  ChevronDown, 
  ChevronUp,
  AlertCircle
} from "lucide-react";
import {
  TIMEZONE_PRESETS,
  todayISO,
  calculateAge,
  calculateFullAgeProfile,
  calculateAgeComparison,
} from "@/src/features/calculators/age";

export default function AgeCalculatorClient() {
  const searchParams = useSearchParams();
  const legacyRef = searchParams.get('ref');

  const { state, setState, hasParams } = useUrlState({
    defaults: { 
      dob: '1995-01-01', 
      as_of: legacyRef || todayISO() 
    },
    debounceMs: 400,
  });

  const dob = (state.dob as string) || '1995-01-01';
  const asOf = (state.as_of as string) || legacyRef || todayISO();
  const [isQrOpen, setIsQrOpen] = useState(false);
  
  // Options panel collapse state
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);

  const [showComparison, setShowComparison] = useState(false);
  const [dob2, setDob2] = useState('');

  // Precision Celestial state (Birth Time & Place/Timezone)
  const [showPrecisionTime, setShowPrecisionTime] = useState(false);
  const [birthTime, setBirthTime] = useState("12:00");
  const [tzOffset, setTzOffset] = useState<number>(() => -new Date().getTimezoneOffset());
  const [astrologySystem, setAstrologySystem] = useState<"tropical" | "vedic">("tropical");

  const setDob = useCallback((v: string) => setState({ dob: v }), [setState]);
  const setAsOf = useCallback((v: string) => setState({ as_of: v }), [setState]);

  const shareUrl = typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}?dob=${encodeURIComponent(dob)}&as_of=${encodeURIComponent(asOf)}`
    : `?dob=${encodeURIComponent(dob)}&as_of=${encodeURIComponent(asOf)}`;

  const resetAll = () => {
    setState({ dob: '1995-01-01', as_of: todayISO() });
    setDob2('');
    setShowComparison(false);
    setShowPrecisionTime(false);
    setBirthTime("12:00");
    setTzOffset(-new Date().getTimezoneOffset());
    setAstrologySystem("tropical");
  };

  const calculationResponse = useMemo(() => {
    return calculateAge({ dateOfBirth: dob, asOfDate: asOf });
  }, [dob, asOf]);

  const result = useMemo(() => {
    if (!calculationResponse.success) return null;
    return calculateFullAgeProfile(dob, asOf, showPrecisionTime, birthTime, tzOffset);
  }, [calculationResponse.success, dob, asOf, showPrecisionTime, birthTime, tzOffset]);

  const comparisonResult = useMemo(() => {
    if (!showComparison || !dob || !dob2) return null;
    return calculateAgeComparison(dob, dob2);
  }, [showComparison, dob, dob2]);

  const activeOptionsCount = (showComparison ? 1 : 0) + (showPrecisionTime ? 1 : 0);

  return (
    <div className="w-full min-w-0 max-w-full space-y-6 sm:space-y-8">
      <SharedResultBanner hasParams={hasParams} toolName="Age Calculator" />
      <QRModal url={shareUrl} isOpen={isQrOpen} onClose={() => setIsQrOpen(false)} />

      <ToolWorkspace
        layout="split"
        input={
          <form 
            data-tool="age-calculator"
            onSubmit={(e) => e.preventDefault()}
            className="grid grid-cols-1 gap-4 sm:gap-6 min-w-0 w-full"
          >
            <HybridDateInput
              label="Date of Birth"
              value={dob}
              onChange={setDob}
              max={asOf}
              description="DD / MM / YYYY"
              id="age-calc-dob"
              name="dob"
              dataInputField="date-of-birth"
            />
            {showComparison && (
              <HybridDateInput
                label="Person 2 Date of Birth"
                value={dob2}
                onChange={setDob2}
                description="DD / MM / YYYY"
                id="age-calc-dob2"
                name="dob2"
                dataInputField="date-of-birth-2"
              />
            )}
            <HybridDateInput
              label="Calculate As Of"
              value={asOf}
              onChange={setAsOf}
              description="DD / MM / YYYY"
              id="age-calc-asof"
              name="as_of"
              dataInputField="as-of-date"
            />
          </form>
        }
        optionsPanel={
          <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm min-w-0 w-full">
            {/* Collapsible Header Button */}
            <button
              type="button"
              onClick={() => setIsOptionsOpen(!isOptionsOpen)}
              aria-expanded={isOptionsOpen}
              className="w-full min-h-11 px-4 py-3 sm:py-3.5 flex items-center justify-between gap-2 hover:bg-elevated/60 transition-colors cursor-pointer text-left outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <div className="flex items-center gap-2 min-w-0">
                <SlidersHorizontal className="w-4 h-4 text-blue flex-shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold text-text uppercase tracking-wider truncate">
                  Calculation Options
                </span>
                {activeOptionsCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-blue/10 text-blue border border-blue/20 flex-shrink-0 tabular-nums">
                    {activeOptionsCount} Active
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-text-muted flex-shrink-0">
                <span className="text-xs font-semibold">{isOptionsOpen ? "Hide" : "Customize"}</span>
                {isOptionsOpen ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
              </div>
            </button>

            {/* Collapsible Content */}
            {isOptionsOpen && (
              <div className="p-4 border-t border-border space-y-4">
                {/* Compare Ages Mode Toggle */}
                <div className="flex items-center justify-between p-3 bg-elevated/40 border border-border/80 rounded-xl gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
                      <Users className="w-3.5 h-3.5 text-blue flex-shrink-0" aria-hidden="true" />
                      <span>Age Comparison Mode</span>
                    </div>
                    <p className="text-xs text-text-muted">Compare age difference between two individuals</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowComparison(!showComparison)}
                    aria-pressed={showComparison}
                    className={`min-h-11 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex-shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      showComparison
                        ? "bg-blue text-white shadow-sm"
                        : "bg-elevated text-text-muted hover:text-text border border-border"
                    }`}
                  >
                    {showComparison ? "Enabled" : "Disabled"}
                  </button>
                </div>

                {/* Precision Celestial Parameters Toggle */}
                <div className="space-y-3 p-3 bg-elevated/40 border border-border/80 rounded-xl min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
                        <Sparkles className="w-3.5 h-3.5 text-blue flex-shrink-0" aria-hidden="true" />
                        <span>Precision Birth Time & Location</span>
                      </div>
                      <p className="text-xs text-text-muted">Exact birth time & timezone for ephemeris accuracy</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPrecisionTime(!showPrecisionTime)}
                      aria-pressed={showPrecisionTime}
                      className={`min-h-11 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex-shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                        showPrecisionTime
                          ? "bg-blue text-white shadow-sm"
                          : "bg-elevated text-text-muted hover:text-text border border-border"
                      }`}
                    >
                      {showPrecisionTime ? "Active" : "Off"}
                    </button>
                  </div>

                  {showPrecisionTime && (
                    <div className="space-y-3 pt-3 border-t border-border/50 text-xs min-w-0 w-full">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0 w-full">
                        <div className="space-y-1.5 min-w-0 w-full">
                          <label htmlFor="birth-time-input" className="flex items-center gap-1.5 font-medium text-text">
                            <Clock className="w-3.5 h-3.5 text-blue flex-shrink-0" aria-hidden="true" />
                            <span>Birth Time (24h)</span>
                          </label>
                          <input
                            id="birth-time-input"
                            name="birth_time"
                            type="time"
                            value={birthTime}
                            onChange={(e) => setBirthTime(e.target.value)}
                            className="w-full min-w-0 min-h-11 bg-surface border border-border rounded-xl px-3 py-2 text-text outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus:border-border-focus text-sm"
                          />
                        </div>

                        <div className="space-y-1.5 min-w-0 w-full overflow-hidden">
                          <label htmlFor="birth-tz-select" className="flex items-center gap-1.5 font-medium text-text min-w-0">
                            <Globe className="w-3.5 h-3.5 text-blue flex-shrink-0" aria-hidden="true" />
                            <span className="truncate">Timezone / Location</span>
                          </label>
                          <select
                            id="birth-tz-select"
                            name="birth_tz"
                            value={tzOffset}
                            onChange={(e) => setTzOffset(Number(e.target.value))}
                            className="w-full min-w-0 max-w-full min-h-11 bg-surface border border-border rounded-xl px-3 py-2 text-text outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus:border-border-focus text-xs sm:text-sm truncate"
                          >
                            {TIMEZONE_PRESETS.map((tz) => (
                              <option key={tz.id} value={tz.offset}>
                                {tz.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        }
        output={
          result ? (
            <div className="space-y-5 sm:space-y-6 min-w-0 w-full" aria-live="polite">
              {/* Machine-readable outputs for automation / agents */}
              <div className="sr-only" aria-hidden="true">
                <output data-result-field="years">{result.years}</output>
                <output data-result-field="months">{result.months}</output>
                <output data-result-field="days">{result.days}</output>
              </div>

              {/* Header Actions Row */}
              <div className="flex items-center justify-between gap-3 min-w-0 w-full">
                <h3 className="text-base sm:text-lg font-semibold text-text truncate">Calculated Age</h3>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button 
                    type="button"
                    onClick={resetAll}
                    className="min-h-11 flex items-center justify-center gap-1.5 bg-elevated border border-border rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-text-muted hover:text-text transition-colors cursor-pointer whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    title="Reset to defaults"
                  >
                    <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                  <ShareButton
                    url={shareUrl}
                    title={`Age: ${result.years} years ${result.months} months ${result.days} days — KaruviLab`}
                    onQrClick={() => setIsQrOpen(true)}
                  />
                </div>
              </div>
              
              {/* Section 1: Primary Result */}
              <div className="w-full min-w-0">
                <MetricCard 
                  label="Exact Age" 
                  value={`${result.years} Years, ${result.months} Months, ${result.days} Days`} 
                  accent 
                  className="bg-primary/5 border-primary/20 shadow-sm w-full min-w-0"
                  valueClassName="text-lg xs:text-xl sm:text-2xl md:text-3xl text-blue leading-tight"
                  sub="Calculated to the exact day from date of birth"
                  dataResultField="exact-age"
                />
              </div>

              {/* Section 2: Birthday Countdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4 w-full min-w-0">
                <MetricCard 
                  label="Next Birthday" 
                  value={result.nextBirthday || ''} 
                  dataResultField="next-birthday"
                />
                <MetricCard 
                  label="Days Until Birthday" 
                  value={`${result.daysUntilNextBirthday.toLocaleString()} 🎂`} 
                  dataResultField="days-until-next-birthday"
                />
              </div>

              {/* Section 3: Time Breakdown */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2 sm:gap-3 w-full min-w-0">
                <MetricCard 
                  label="Total Months" 
                  value={result.totalMonths.toLocaleString()} 
                  dataResultField="total-months"
                />
                <MetricCard 
                  label="Total Weeks" 
                  value={result.totalWeeks.toLocaleString(undefined, { maximumFractionDigits: 1 })} 
                  dataResultField="total-weeks"
                />
                <MetricCard 
                  label="Total Days" 
                  value={result.totalDays.toLocaleString()} 
                  dataResultField="total-days"
                />
                <MetricCard 
                  label="Total Hours" 
                  value={result.totalHours.toLocaleString()} 
                  dataResultField="total-hours"
                />
                <MetricCard 
                  label="Total Minutes" 
                  value={result.totalMinutes.toLocaleString()} 
                  dataResultField="total-minutes"
                />
                <MetricCard 
                  label="Total Seconds" 
                  value={result.totalSeconds.toLocaleString()} 
                  dataResultField="total-seconds"
                />
              </div>

              {/* Age Difference (Comparison Mode) */}
              {showComparison && comparisonResult && (
                <div className="w-full min-w-0">
                  <MetricCard 
                    label="Age Difference (Comparison)" 
                    value={`${comparisonResult.years} Years, ${comparisonResult.months} Months, ${comparisonResult.days} Days`} 
                    accent
                    className="bg-blue/5 border-blue/20 w-full min-w-0"
                    valueClassName="text-base xs:text-lg sm:text-xl"
                    sub={`Between Person 1 (${dob}) and Person 2 (${dob2})`}
                    dataResultField="age-difference"
                  />
                </div>
              )}

              {/* Section 4: Zodiac & Celestial Profile (With Ephemeris Switcher right above) */}
              <div className="space-y-3 sm:space-y-4 min-w-0 w-full bg-surface border border-border rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0 w-full pb-3 border-b border-border/60">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-text min-w-0">
                    <Sparkles className="w-4 h-4 text-blue flex-shrink-0" aria-hidden="true" />
                    <span className="truncate">Zodiac & Celestial Profile</span>
                  </div>

                  {/* Ephemeris System Switcher positioned directly above Celestial Profile */}
                  <div className="inline-flex items-center bg-elevated p-1 rounded-xl border border-border text-xs self-start sm:self-auto gap-1" role="group" aria-label="Astrology ephemeris system">
                    <button
                      type="button"
                      onClick={() => setAstrologySystem("tropical")}
                      aria-pressed={astrologySystem === "tropical"}
                      className={`min-h-11 px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer text-xs outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                        astrologySystem === "tropical"
                          ? "bg-blue text-white shadow-sm font-bold"
                          : "text-text-muted hover:text-text"
                      }`}
                    >
                      Western (Tropical)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAstrologySystem("vedic")}
                      aria-pressed={astrologySystem === "vedic"}
                      className={`min-h-11 px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer text-xs outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                        astrologySystem === "vedic"
                          ? "bg-blue text-white shadow-sm font-bold"
                          : "text-text-muted hover:text-text"
                      }`}
                    >
                      Vedic (Lahiri Sidereal)
                    </button>
                  </div>
                </div>
                
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 sm:gap-3 w-full min-w-0">
                  <MetricCard 
                    label="Sun Sign" 
                    value={result.sunSign}
                    sub={`${result.sunElement} • ${result.sunDates}`} 
                    dataResultField="sun-sign"
                  />
                  <MetricCard 
                    label="Moon Sign" 
                    value={astrologySystem === "tropical" ? result.tropicalMoon : result.vedicRasi} 
                    sub={
                      astrologySystem === "tropical"
                        ? `${result.tropicalElement} • ${result.tropicalDeg}`
                        : `${result.vedicElement} • ${result.vedicDeg} (Lahiri)`
                    } 
                    dataResultField="moon-sign"
                  />
                  <MetricCard 
                    label="Nakshatra (Mansion)" 
                    value={result.nakshatra} 
                    sub={result.nakshatraPada} 
                    dataResultField="nakshatra"
                  />
                  <MetricCard 
                    label="Birth Moon Phase" 
                    value={result.moonPhase} 
                    sub={`${result.moonIllumination} Illumination`} 
                    dataResultField="moon-phase"
                  />
                  <MetricCard 
                    label="Chinese Zodiac" 
                    value={result.chineseZodiac} 
                    sub="Lunar Year Stem" 
                    dataResultField="chinese-zodiac"
                  />
                  <MetricCard 
                    label="Ayanamsa (Precession)" 
                    value={result.ephemeris.ayanamsa} 
                    sub="Chitra Paksha / Lahiri" 
                    dataResultField="ayanamsa"
                  />
                </div>

                {/* Planetary Positions Ephemeris Table */}
                <div className="border border-border rounded-xl overflow-hidden bg-elevated/30 w-full min-w-0 max-w-full mt-3">
                  <div className="px-3 py-2 sm:px-3.5 sm:py-2.5 bg-elevated/80 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-1 min-w-0">
                    <span className="text-xs font-bold text-text uppercase tracking-wider truncate">
                      {astrologySystem === "tropical" ? "Western / Tropical Positions" : "Vedic / Sidereal Positions"}
                    </span>
                    <span className="text-xs text-text-muted truncate">
                      Ephemeris Longitudes at Birth
                    </span>
                  </div>

                  <div className="overflow-x-auto w-full max-w-full min-w-0">
                    <table className="w-full text-left text-xs border-collapse min-w-[280px]" data-result-field="ephemeris-table">
                      <thead>
                        <tr className="border-b border-border text-text-muted bg-elevated/50">
                          <th className="py-2 px-2.5 sm:px-4 font-semibold">Planet</th>
                          <th className="py-2 px-2.5 sm:px-4 font-semibold">Position</th>
                          <th className="py-2 px-2.5 sm:px-4 font-semibold">Element</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {result.ephemeris.planets.map((planet) => (
                          <tr key={planet.name} className="hover:bg-elevated/40 transition-colors">
                            <td className="py-2 px-2.5 sm:px-4 font-medium text-text flex items-center gap-1.5 whitespace-nowrap min-w-0">
                              <span className="text-sm flex-shrink-0" aria-hidden="true">{planet.symbol}</span>
                              <span className="truncate">{planet.name}</span>
                            </td>
                            <td className="py-2 px-2.5 sm:px-4 font-semibold text-text whitespace-nowrap tabular-nums">
                              {astrologySystem === "tropical" ? planet.trop : planet.ved}
                            </td>
                            <td className="py-2 px-2.5 sm:px-4 text-text-muted whitespace-nowrap">
                              {astrologySystem === "tropical" ? planet.tropElement : planet.vedElement}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Section 5: Life Statistics & Biological Estimates */}
              <div className="space-y-3 min-w-0 w-full">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-text-muted min-w-0">
                  <HeartPulse className="w-3.5 h-3.5 text-error flex-shrink-0" aria-hidden="true" />
                  <span className="truncate">Life Statistics & Bio-Estimates</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 w-full min-w-0">
                  <MetricCard 
                    label="Days Lived" 
                    value={result.totalDays.toLocaleString()} 
                    sub={`${result.totalWeeks.toLocaleString(undefined, { maximumFractionDigits: 1 })} wks`} 
                    dataResultField="days-lived"
                  />
                  <MetricCard 
                    label="Months Lived" 
                    value={result.totalMonths.toLocaleString()} 
                    sub={`${result.totalHours.toLocaleString()} hrs`} 
                    dataResultField="months-lived"
                  />
                  <MetricCard 
                    label="Estimated Heartbeats" 
                    value={result.approxHeartbeats.toLocaleString()} 
                    sub="~75 bpm (est)" 
                    dataResultField="estimated-heartbeats"
                  />
                  <MetricCard 
                    label="Estimated Sleep" 
                    value={`${result.approxSleepHours.toLocaleString()} hrs`} 
                    sub="~8 hrs/day (1/3 life)" 
                    dataResultField="estimated-sleep-hours"
                  />
                  <MetricCard 
                    label="Estimated Breaths" 
                    value={result.approxBreaths.toLocaleString()} 
                    sub="~16 bpm (est)" 
                    dataResultField="estimated-breaths"
                  />
                  <MetricCard 
                    label="Year Progress" 
                    value={`${result.yearProgressPct.toFixed(1)}%`} 
                    sub={`Year ${asOf.split('-')[0]} elapsed`} 
                    dataResultField="year-progress-pct"
                  />
                  <MetricCard 
                    label="Statistical Lifespan" 
                    value={`${result.lifespanProgressPct.toFixed(1)}%`} 
                    sub="80-yr baseline" 
                    dataResultField="lifespan-progress-pct"
                  />
                  <MetricCard 
                    label="Total Seconds" 
                    value={result.totalSeconds.toLocaleString()} 
                    sub="Total seconds" 
                    dataResultField="total-seconds"
                  />
                </div>
              </div>

              {/* Section 6: Birth Info & Traditional Gems */}
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 w-full min-w-0">
                <MetricCard label="Birth Day" value={result.birthDayOfWeek} dataResultField="birth-day-of-week" />
                <MetricCard label="Leap Year Birth" value={result.isLeapYearBirth ? "Yes" : "No"} dataResultField="is-leap-year-birth" />
                <MetricCard label="Birthstone" value={result.birthstone} dataResultField="birthstone" />
                <MetricCard label="Birth Flower" value={result.birthFlower} dataResultField="birth-flower" />
              </div>
            </div>
          ) : !calculationResponse.success ? (
            <div 
              role="alert" 
              aria-live="assertive" 
              data-error-code={calculationResponse.error.code}
              data-error-message={calculationResponse.error.message}
              className="p-5 sm:p-6 rounded-2xl sm:rounded-3xl bg-error/5 border border-error/20 space-y-4 text-text min-w-0 w-full"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-error flex-shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1 min-w-0 flex-1">
                  <h3 className="font-bold text-sm sm:text-base text-error">
                    {calculationResponse.error.code === 'DOB_AFTER_AS_OF_DATE' 
                      ? 'Date of Birth In Future' 
                      : calculationResponse.error.code === 'MISSING_DOB'
                      ? 'Date of Birth Required'
                      : 'Invalid Date Format'}
                  </h3>
                  <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                    {calculationResponse.error.message}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-error/10 flex flex-wrap items-center gap-2">
                {calculationResponse.error.code === 'DOB_AFTER_AS_OF_DATE' && (
                  <button
                    type="button"
                    onClick={() => setAsOf(todayISO())}
                    className="min-h-11 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue text-white hover:bg-blue/90 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    Set Calculation Date to Today
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetAll}
                  className="min-h-11 px-3.5 py-2 rounded-xl text-xs font-semibold bg-elevated border border-border text-text hover:text-blue transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  Reset to Default Dates
                </button>
              </div>
            </div>
          ) : null
        }
      />
    </div>
  );
}

