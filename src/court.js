'use strict';

const HALF_W = 16, HALF_H = 9.6, R = 0.4, PH = 2.1, PW = 0.8;
const PADDLE_X = 14, FACE = PADDLE_X - PW / 2;
const PADDLE_SPEED = 15, PADDLE_ACCEL = 190;
const PADDLE_MAX_Z = HALF_H - PH;

if (typeof module !== 'undefined') module.exports = { HALF_W, HALF_H, R, PH, PW, PADDLE_X, FACE, PADDLE_SPEED, PADDLE_ACCEL, PADDLE_MAX_Z };
