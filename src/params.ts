import { defineParams } from '@sveltejs/kit/params';

export const params = defineParams({
  // Log IDs are positive integers without leading zeros, so each log has one URL.
  logid: (param) => (/^[1-9]\d{0,9}$/.test(param) ? Number(param) : undefined),
});
