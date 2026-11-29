import {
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
