import { fareyEdgeStyle } from "./fareyColors";
export type DomainSide = "T" | "S";
export const domainEdgeColor: Record<DomainSide, string> = {
  T: "#0072b2",
  S: "#d55e00",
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
            <i style={{ background: domainEdgeColor[side] }} />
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
