import { v4 as uuid } from 'uuid';

const DEVICE_ID_KEY = 'trade-journal-device-id';

/** 本机稳定设备 id，首次生成后持久化到 localStorage */
export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = uuid();
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    // localStorage 不可用时降级为进程内临时 id
    return 'ephemeral-device';
  }
}
