export const MOCK_API_MARKER = '__PULIKKAL_MOCK_API__';

export { handle, handleWithRoutes } from './handle';
export { installMockApi, type InstallMockApiOptions } from './install';
export {
  controls,
  type FailNextRule,
  type MockControls,
  type MockControlsState,
  type MockDataSet,
  type MockSpeed,
} from './controls';
export type { MockAnswer, MockRequest, RouteEntry } from './routes/types';
