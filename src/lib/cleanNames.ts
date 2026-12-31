// File names for the metadata tools: "-clean" before the extension, and
// "(2)" where two files in one ZIP would share a name.
export const cleanName = (name: string) => {
	const dot = name.lastIndexOf('.');
	return dot > 0 ? `${name.slice(0, dot)}-clean${name.slice(dot)}` : `${name}-clean`;
};

export function zipNames(names: string[]): string[] {
	const seen: Record<string, number> = {};
	return names.map((original) => {
		const name = cleanName(original);
		const n = (seen[name.toLowerCase()] ?? 0) + 1;
		seen[name.toLowerCase()] = n;
		if (n === 1) return name;
		const dot = name.lastIndexOf('.');
		return dot > 0 ? `${name.slice(0, dot)} (${n})${name.slice(dot)}` : `${name} (${n})`;
	});
}
