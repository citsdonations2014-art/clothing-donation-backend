const pickupCalendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export const isCalendarDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const pickupToday = () => pickupCalendar.format(new Date());

export const pickupDateRange = ({ from, to }) => ({
  ...(from && { $gte: new Date(`${from}T00:00:00.000+05:30`) }),
  ...(to && { $lte: new Date(`${to}T23:59:59.999+05:30`) }),
});
