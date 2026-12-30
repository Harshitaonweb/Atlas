import type { ComponentType } from 'react';
import type { ModuleId } from '../lib/types';
import Analytics from './Analytics';
import AtlasAI from './AtlasAI';
import CommandCentre from './CommandCentre';
import DigitalEarth from './DigitalEarth';
import Environment from './Environment';
import Flood from './Flood';
import Infrastructure from './Infrastructure';
import Reports from './Reports';
import Settings from './Settings';
import SimulationLab from './SimulationLab';
import TimeMachine from './TimeMachine';
import Traffic from './Traffic';

export const MODULE_COMPONENTS: Record<ModuleId, ComponentType> = {
  command: CommandCentre, earth: DigitalEarth, traffic: Traffic, flood: Flood, environment: Environment,
  infrastructure: Infrastructure, simulation: SimulationLab, timemachine: TimeMachine, ai: AtlasAI,
  analytics: Analytics, reports: Reports, settings: Settings,
};
