import { useRef } from 'react';
import VariableProximity from './VariableProximity/VariableProximity';

/**
 * Workspace: die Assistenten, an die eine App ihre Werkzeuge per MCP weitergibt. Die Buchstaben nahe
 * am Cursor werden fett (VariableProximity aus React Bits), wie Fett neben dünn in den Überschriften.
 */
export default function AssistantNames({ names }: { names: string[] }) {
	const box = useRef<HTMLDivElement>(null);
	return (
		<div ref={box} className="names">
			{names.map((name) => (
				<VariableProximity
					key={name}
					label={name}
					className="name"
					fromFontVariationSettings="'wght' 250"
					toFontVariationSettings="'wght' 800"
					containerRef={box}
					radius={140}
					falloff="gaussian"
					idleWave
				/>
			))}
		</div>
	);
}
