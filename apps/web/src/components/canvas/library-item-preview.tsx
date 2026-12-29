/**
 * Mini-Vorschau eines Bibliotheks-Items (SVG, viewBox aus Element-BBox).
 */

import { CanvasRenderer } from "@/components/canvas/canvas-renderer";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CanvasScene, getCombinedBBox } from "@skedra/canvas-core";
import type { CanvasElement } from "@skedra/canvas-core";
import { useMemo } from "react";
import { getLibraryPreviewBackground } from "./library-preview-background";

interface LibraryItemPreviewProps {
	elements: CanvasElement[];
	className?: string;
}

export function LibraryItemPreview({
	elements,
	className,
}: LibraryItemPreviewProps) {
	const { t } = useI18n();
	const { scene, viewBox, background } = useMemo(() => {
		const bbox = getCombinedBBox(elements);
		const padding = 10;
		const vb = bbox
			? `${bbox.x - padding} ${bbox.y - padding} ${bbox.width + padding * 2} ${bbox.height + padding * 2}`
			: "0 0 48 48";
		return {
			scene: CanvasScene.from(elements),
			viewBox: vb,
			background: getLibraryPreviewBackground(elements),
		};
	}, [elements]);

	if (elements.length === 0) {
		return (
			<div
				className={cn(
					"aspect-square w-full rounded-md border border-dashed border-border/50 bg-muted/20",
					className,
				)}
			/>
		);
	}

	return (
		<div
			className={cn(
				"flex aspect-square w-full items-center justify-center overflow-hidden rounded-md border border-border/50 p-1",
				className,
			)}
			style={{ backgroundColor: background }}
		>
			<svg
				viewBox={viewBox}
				className="h-full w-full max-h-full max-w-full"
				preserveAspectRatio="xMidYMid meet"
				aria-hidden
			>
				<title>{t("canvasExtras.itemPreview")}</title>
				<CanvasRenderer scene={scene} selectedIds={new Set()} />
			</svg>
		</div>
	);
}
