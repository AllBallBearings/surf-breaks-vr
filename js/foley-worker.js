import { soundBank } from './foley.js';

const bank = soundBank();
const buffers = Object.values(bank).flat().flatMap(voice=>voice.data.map(channel=>channel.buffer));
postMessage(bank,buffers);
close();
