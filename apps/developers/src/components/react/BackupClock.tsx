import { useEffect, useState } from 'react';
import Counter from './Counter/Counter';

/**
 * Betrieb: Zeit bis zum nächsten Backup (manifest `backup: {schedule: hourly}`), live bis zur
 * nächsten vollen Stunde. Die Ziffern rollen mit Counter aus React Bits.
 */
export default function BackupClock({ fontSize = 120 }: { fontSize?: number }) {
	const left = () => {
		const now = new Date();
		const s = 3600 - (now.getMinutes() * 60 + now.getSeconds());
		return { m: Math.floor(s / 60) % 60, s: s % 60 };
	};
	const [time, setTime] = useState({ m: 0, s: 0 });
	useEffect(() => {
		setTime(left());
		const id = window.setInterval(() => setTime(left()), 1000);
		return () => window.clearInterval(id);
	}, []);
	const digit = { fontSize, fontWeight: 300, textColor: 'currentColor', minDigits: 2, gap: 0, padding: 0, duration: 0.5, bounce: 0 };
	return (
		<div className="backup-clock" role="timer" aria-label={`Nächstes Backup in ${time.m} Minuten`}>
			<Counter value={time.m} {...digit} />
			<span className="backup-colon" style={{ fontSize, fontWeight: 300 }}>:</span>
			<Counter value={time.s} {...digit} />
		</div>
	);
}
