import { useMemo } from 'react';
import { computeHandicap, type HandicapSummary } from '../domain/handicap';
import { useAppData } from './store';

export function useHandicap(): HandicapSummary {
  const { rounds, settings } = useAppData();
  return useMemo(() => computeHandicap(rounds, settings.ratings), [rounds, settings.ratings]);
}
