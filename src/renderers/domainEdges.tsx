import { fareyEdgeStyle } from "./fareyColors";
export type DomainSide = "T" | "S";
export const domainEdgeColor: Record<DomainSide, string> = {
  T: "#56B4E9",
  S: "#d55e00",
};
export const domainEdgeDash: Record<DomainSide, number[]> = {
  T: [6, 4],
  S: [],
};
export function DomainEdgeLegend({
  domain = true,
  farey = false,
}: {
  domain?: boolean;
  farey?: boolean;
}) {
  return (
    <div
      className="domain-edge-legend"
      aria-label="Fundamental-domain edge colors"
    >
      {domain &&
        (["T", "S"] as const).map((side) => (
          <span key={side}>
            <i
              aria-hidden="true"
              style={{
                height: 2,
                background:
                  side === "T"
                    ? `repeating-linear-gradient(to right, ${domainEdgeColor.T} 0 6px, transparent 6px 10px)`
                    : domainEdgeColor.S,
              }}
            />
            {side}-paired edges
          </span>
        ))}
      {farey && (
        <span>
          <i style={{ background: fareyEdgeStyle.color }} />
          Farey edges
        </span>
      )}
    </div>
  );
}
