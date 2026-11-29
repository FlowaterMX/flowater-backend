import {
  LEAK_ALERT_AFTER_S,
  LEAK_ALERT_MESSAGE,
  LEAK_ALERT_TYPE,
  LEAK_CLOSE_OUT_READINGS,
  LEAK_MAX_L_MIN,
  LEAK_MIN_L_MIN,
  TAP_CLOSE_LOW_READINGS,
  TAP_OPEN_ALERT_AFTER_S,
  TAP_OPEN_ALERT_MESSAGE,
  TAP_OPEN_ALERT_TYPE,
  TAP_OPEN_MIN_L_MIN,
} from '../../constants.js';
import type { AlertRule } from '../../models/alert.js';

export const openTapRule: AlertRule = {
  type: TAP_OPEN_ALERT_TYPE,
  message: TAP_OPEN_ALERT_MESSAGE,
  isInRange: (flow) => flow >= TAP_OPEN_MIN_L_MIN,
  alertAfterS: TAP_OPEN_ALERT_AFTER_S,
  closeOutReadings: TAP_CLOSE_LOW_READINGS,
};

export const leakRule: AlertRule = {
  type: LEAK_ALERT_TYPE,
  message: LEAK_ALERT_MESSAGE,
  isInRange: (flow) => flow >= LEAK_MIN_L_MIN && flow < LEAK_MAX_L_MIN,
  alertAfterS: LEAK_ALERT_AFTER_S,
  closeOutReadings: LEAK_CLOSE_OUT_READINGS,
};
