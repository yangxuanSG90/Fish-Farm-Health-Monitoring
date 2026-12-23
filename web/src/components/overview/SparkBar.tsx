interface Props {
  values: number[];
  min?: number;
  max?: number;
  className?: string;
}

export function SparkBar({ values, min = 70, max = 100, className }: Props) {
  if (!values.length) return null;
  const w = 100;
  const h = 26;
  const stepX = w / Math.max(1, values.length - 1);
  const norm = (v: number) => h - ((v - min) / (max - min)) * h;

  let d = `M 0 ${norm(values[0]).toFixed(2)}`;
  for (let i = 1; i < values.length; i++) {
    d += ` L ${(i * stepX).toFixed(2)} ${norm(values[i]).toFixed(2)}`;
  }
  const fill = `${d} L ${w} ${h} L 0 ${h} Z`;

  return (
    <svg className={["pod-card-spark", className].filter(Boolean).join(" ")} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <path className="pod-card-spark-fill" d={fill} />
      <path className="pod-card-spark-line" d={d} />
    </svg>
  );
}
