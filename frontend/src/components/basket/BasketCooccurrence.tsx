import StateMessage from "../StateMessage";
import CsvExportButton from "../CsvExportButton";
import { formatCount } from "../../lib/format";
import type { ProductAffinityCooccurrence } from "../../services/api";

export default function BasketCooccurrence({
  data,
}: {
  data: ProductAffinityCooccurrence;
}) {
  if (data.items.length < 2) {
    return <StateMessage variant="empty">No co-occurring article pairs match these filters.</StateMessage>;
  }

  let strongest = { count: 0, left: "", right: "" };
  let maxPairCount = 0;
  data.items.forEach((left, rowIndex) => {
    data.items.forEach((right, columnIndex) => {
      if (rowIndex === columnIndex) return;
      const count = data.matrix[rowIndex]?.[columnIndex] ?? 0;
      maxPairCount = Math.max(maxPairCount, count);
      if (count > strongest.count) strongest = { count, left, right };
    });
  });
  if (strongest.left > strongest.right) {
    [strongest.left, strongest.right] = [strongest.right, strongest.left];
  }
  const exclusionLabel = `${formatCount(data.excluded_item_count)} articles excluded by the top-30 limit`;
  const accessibleLabel = `Co-occurrence for the top ${formatCount(data.items.length)} articles. Strongest pair: ${strongest.left} and ${strongest.right}, appearing in ${formatCount(strongest.count)} bills. ${exclusionLabel}.`;

  const exportRows = data.items.map((left, rowIndex) => ({
    article: left,
    ...Object.fromEntries(data.items.map((right, columnIndex) => [
      right, data.matrix[rowIndex]?.[columnIndex] ?? 0,
    ])),
  }));

  return (
    <figure className="chart-card trends-cooccurrence-card" aria-label={accessibleLabel}>
      <div className="raw-table-export">
        <CsvExportButton filename="tnm-basket-cooccurrence.csv" columns={[
          { key: "article", label: "Article" },
          ...data.items.map((item) => ({ key: item, label: item })),
        ]} rows={exportRows} />
      </div>
      <div className="trends-heatmap trends-cooccurrence-scroll">
        <table className="trends-cooccurrence">
          <caption className="trends-cooccurrence-caption">
            Bills containing each article pair. Diagonal cells show each article&apos;s bill frequency.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="trends-cooccurrence-corner">Article</th>
              {data.items.map((item) => (
                <th key={item} scope="col" title={item}>
                  <span>{item}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.items.map((left, rowIndex) => (
              <tr key={left}>
                <th scope="row" title={left}>{left}</th>
                {data.items.map((right, columnIndex) => {
                  const count = data.matrix[rowIndex]?.[columnIndex] ?? 0;
                  const diagonal = rowIndex === columnIndex;
                  const intensity = !diagonal && count > 0 && maxPairCount > 0
                    ? Math.min(4, Math.ceil((count / maxPairCount) * 4))
                    : 0;
                  const label = diagonal
                    ? `${left}: ${formatCount(count)} bills`
                    : `${left} and ${right}: ${formatCount(count)} bills together`;
                  return (
                    <td key={right}>
                      <span
                        className={`trends-heatmap-cell${intensity ? ` trends-heatmap-cell--${intensity}` : ""}${diagonal ? " trends-cooccurrence-diagonal" : ""}`}
                        aria-label={label}
                        title={label}
                      >
                        {count}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption className="chart-card-caption">
        <span>Top {formatCount(data.items.length)} articles by bill frequency</span>
        <span className="chart-card-exclusions">{exclusionLabel}</span>
      </figcaption>
    </figure>
  );
}
