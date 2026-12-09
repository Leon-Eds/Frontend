import React from "react";

/** onDark: for use on the green page header, where the usual dark green would disappear */
export function LeonEdLogoText({ onDark = false }: { onDark?: boolean } = {}) {
  return (
    <span className="font-bold">
      <span style={{ color: onDark ? '#ffffff' : '#053d26' }}>Leon</span>
      <span style={{ color: onDark ? '#f0a35e' : '#b45309' }}>Ed</span>
    </span>
  );
}

export function FormattedText({ text }: { text: string }) {
  if (!text) return null;
  const parts = text.split("LeonEd");
  return (
    <>
      {parts.map((part, index) => (
        <React.Fragment key={index}>
          {part}
          {index < parts.length - 1 && <LeonEdLogoText />}
        </React.Fragment>
      ))}
    </>
  );
}
