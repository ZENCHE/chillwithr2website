import data from '../data/ycv.json';

export type YcvGuest = {
  date: string;
  label: string;
  name: string;
  role: string;
  handle: string;
  photo: string;
  episode?: string;
  upcoming?: boolean;
};

export type YcvSeries = {
  series: string;
  announcement: string;
  intro: string;
  guests: YcvGuest[];
};

export const ycv = data as YcvSeries;

const longMonths = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const longWeekdays = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

export function ycvLongDate(isoDate: string) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return `${longWeekdays[date.getUTCDay()]} ${day} ${longMonths[month - 1]}`;
}
