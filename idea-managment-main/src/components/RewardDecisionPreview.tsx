import React, { useMemo } from 'react';
import { DECISION_PAGE, DecisionData, layoutDecision, MeasureText } from '../utils/rewardDecision';

const MM_PER_PT = 25.4 / 72;
// Tinos (font trong PDF) có cùng bề rộng chữ với Times New Roman.
const FONT_FAMILY = '"Times New Roman", Tinos, "Liberation Serif", serif';

function createMeasure(): MeasureText {
  const context = document.createElement('canvas').getContext?.('2d');
  return (text, size, style) => {
    if (!context) return text.length * size * 0.45 * MM_PER_PT;
    context.font = `${style.includes('italic') ? 'italic ' : ''}${style.includes('bold') ? 'bold ' : ''}100px ${FONT_FAMILY}`;
    return (context.measureText(text).width / 100) * size * MM_PER_PT;
  };
}

/** Xem trước trang quyết định, dùng chung bố cục với bản PDF. */
const RewardDecisionPreview: React.FC<{ data: DecisionData; width: number; sealImage?: string }> = ({ data, width, sealImage }) => {
  const measure = useMemo(createMeasure, []);
  const { lines, seal } = layoutDecision(data, measure);
  return (
    <svg
      role="img"
      aria-label="Xem trước quyết định khen thưởng"
      viewBox={`0 0 ${DECISION_PAGE.width} ${DECISION_PAGE.height}`}
      width={width}
      height={(width * DECISION_PAGE.height) / DECISION_PAGE.width}
      style={{ background: '#fff', boxShadow: '0 18px 50px rgba(15, 23, 42, 0.2)', display: 'block' }}
    >
      {lines.map((line, index) => (
        <text
          key={index}
          x={line.x}
          y={line.y}
          fontFamily={FONT_FAMILY}
          fontSize={line.size * MM_PER_PT}
          fontWeight={line.style.includes('bold') ? 700 : 400}
          fontStyle={line.style.includes('italic') ? 'italic' : 'normal'}
          textAnchor={line.align === 'center' ? 'middle' : 'start'}
          fill={line.color || '#000'}
        >
          {line.text}
        </text>
      ))}
      {sealImage && <image href={sealImage} x={seal.x} y={seal.y} width={seal.size} height={seal.size} />}
    </svg>
  );
};

export default RewardDecisionPreview;
