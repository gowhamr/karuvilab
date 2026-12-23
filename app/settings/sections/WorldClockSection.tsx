"use client";

import { memo } from "react";
import { useWorldClockStore } from "@/src/features/world-clock/store";
import { SettingRow, SettingSelect, SettingSwitch } from "../components/SettingUI";
import { Globe, Clock, Gauge, Briefcase, Timer, Compass } from "lucide-react";

export const WorldClockSection = memo(function WorldClockSection() {
  const settings = useWorldClockStore(state => state.settings);
  const updateSettings = useWorldClockStore(state => state.updateSettings);

  return (
    <div className="space-y-2">
      <SettingRow 
        label="Primary Display Label" 
        description="Choose what information takes the most prominent spot on your clock cards."
        icon={Globe}
        helpText="If you track multiple teams across different regions, setting this to Custom Label allows you to name them 'Dev Team 1', 'Client Office', etc."
      >
        <SettingSelect 
          value={settings.primaryLabel}
          ariaLabel="Primary Display Label"
          onChange={(val) => updateSettings({ primaryLabel: val as 'city' | 'country' | 'custom' })}
          options={[
            { label: 'City (Default)', value: 'city' },
            { label: 'Country', value: 'country' },
            { label: 'Custom Label', value: 'custom' }
          ]}
        />
      </SettingRow>

      <SettingRow
        label="Time Format"
        description="Switch between 12-hour AM/PM and 24-hour military clock display."
        icon={Clock}
      >
        <SettingSelect
          value={String(settings.hourFormat)}
          ariaLabel="Time Format"
          onChange={(val) => updateSettings({ hourFormat: val === '24' ? 24 : 12 })}
          options={[
            { label: '12-Hour (AM/PM)', value: '12' },
            { label: '24-Hour', value: '24' },
          ]}
        />
      </SettingRow>

      <SettingRow
        label="Show Analog Clock"
        description="Display a live analog dial alongside the digital readout on each card."
        icon={Gauge}
      >
        <SettingSwitch
          checked={settings.showAnalog}
          onChange={(checked) => updateSettings({ showAnalog: checked })}
          ariaLabel="Show Analog Clock"
        />
      </SettingRow>

      <SettingRow
        label="Show Business Hours"
        description="Highlight 9 AM – 6 PM local office hours on each clock card."
        icon={Briefcase}
      >
        <SettingSwitch
          checked={settings.showBusinessHours}
          onChange={(checked) => updateSettings({ showBusinessHours: checked })}
          ariaLabel="Show Business Hours"
        />
      </SettingRow>

      <SettingRow
        label="Show Seconds"
        description="Display live ticking seconds on digital and analog clock faces."
        icon={Timer}
      >
        <SettingSwitch
          checked={settings.showSeconds}
          onChange={(checked) => updateSettings({ showSeconds: checked })}
          ariaLabel="Show Seconds"
        />
      </SettingRow>

      <SettingRow
        label="Show UTC Offset"
        description="Display the UTC offset badge (e.g. UTC+05:30) at the bottom of each card."
        icon={Compass}
      >
        <SettingSwitch
          checked={settings.showUtcOffset}
          onChange={(checked) => updateSettings({ showUtcOffset: checked })}
          ariaLabel="Show UTC Offset"
        />
      </SettingRow>
    </div>
  );
});
