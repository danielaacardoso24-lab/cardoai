import logo from '../../assets/cardo-logo.asset.json';
export function BrandSymbol({ large = false }: { large?: boolean }) { return <span className={large ? 'brand-symbol brand-symbol-large' : 'brand-symbol'} aria-hidden="true"><img src={logo.url} alt="" width={256} height={256} fetchPriority={large ? "high" : "auto"}/></span>; }
export function Brand() { return <span className="brand"><BrandSymbol/><span>Cardo<span className="brand-ai">.AI</span></span></span>; }
