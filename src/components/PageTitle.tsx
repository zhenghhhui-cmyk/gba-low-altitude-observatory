type Props = { kicker: string; title: string; description: string; tag?: string }

export function PageTitle({ kicker, title, description, tag }: Props) {
  return (
    <div className="pageTitle">
      <div className="eyebrow">{kicker}</div>
      <div className="pageTitleRow"><h1>{title}</h1>{tag && <span className="statusPill">{tag}</span>}</div>
      <p>{description}</p>
    </div>
  )
}
