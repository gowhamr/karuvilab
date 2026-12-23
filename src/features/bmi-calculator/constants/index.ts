import { BMIThreshold, BMICategory } from "../types";

export const STANDARD_THRESHOLDS: BMIThreshold[] = [
  {
    label: 'Severely Underweight',
    min: 0, max: 16,
    color: 'text-blue',
    bgColor: 'bg-blue/10',
    borderColor: 'border-blue/30',
    gaugeColor: 'var(--blue)',
    advice: 'Consult a doctor. Significant health risks associated with very low body weight.'
  },
  {
    label: 'Underweight',
    min: 16, max: 18.5,
    color: 'text-ocean',
    bgColor: 'bg-ocean/10',
    borderColor: 'border-ocean/30',
    gaugeColor: 'var(--ocean-blue)',
    advice: 'Below healthy range. Consider increasing caloric intake with nutrient-dense foods.'
  },
  {
    label: 'Normal',
    min: 18.5, max: 25,
    color: 'text-success',
    bgColor: 'bg-success/10',
    borderColor: 'border-success/30',
    gaugeColor: 'var(--success)',
    advice: 'Healthy weight range. Maintain with balanced diet and regular physical activity.'
  },
  {
    label: 'Overweight',
    min: 25, max: 30,
    color: 'text-warning',
    bgColor: 'bg-warning/10',
    borderColor: 'border-warning/30',
    gaugeColor: 'var(--warn)',
    advice: 'Slightly above healthy range. Regular exercise and mindful eating can help.'
  },
  {
    label: 'Obese Class I',
    min: 30, max: 35,
    color: 'text-warning',
    bgColor: 'bg-warning/10',
    borderColor: 'border-warning/30',
    gaugeColor: 'var(--error)',
    advice: 'Increased health risk. Lifestyle changes and medical consultation recommended.'
  },
  {
    label: 'Obese Class II',
    min: 35, max: 40,
    color: 'text-error',
    bgColor: 'bg-error/10',
    borderColor: 'border-error/30',
    gaugeColor: 'var(--error)',
    advice: 'High health risk. Medical supervision strongly recommended.'
  },
  {
    label: 'Obese Class III',
    min: 40, max: Infinity,
    color: 'text-error',
    bgColor: 'bg-error/10',
    borderColor: 'border-error/30',
    gaugeColor: 'var(--error)',
    advice: 'Very high health risk. Please consult a healthcare professional immediately.'
  },
];

export const ASIAN_THRESHOLDS = [
  { label: 'Underweight' as BMICategory,  min: 0,    max: 18.5 },
  { label: 'Normal' as BMICategory,       min: 18.5, max: 23   },
  { label: 'Overweight' as BMICategory,   min: 23,   max: 27.5 },
  { label: 'Obese Class I' as BMICategory,        min: 27.5, max: Infinity },
];
