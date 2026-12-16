/** Dateien, die bun build als Text einbettet (import … with { type: 'text' }). */
declare module '*.svg' {
	const text: string;
	export default text;
}
