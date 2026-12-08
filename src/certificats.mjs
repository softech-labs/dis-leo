// Certains antivirus (Kaspersky, ESET, Avast…) inspectent les connexions sécurisées avec leur propre
// certificat, installé dans Windows. Node ne regarde pas ce magasin par défaut : sans ceci, toutes
// les connexions internet de Léo échouent (« self-signed certificate in certificate chain »).
import tls from 'node:tls';
try {
  if (typeof tls.getCACertificates === 'function' && typeof tls.setDefaultCACertificates === 'function') {
    tls.setDefaultCACertificates([...new Set([...tls.getCACertificates('default'), ...tls.getCACertificates('system')])]);
  }
} catch { /* ancienne version de Node : on garde les certificats par défaut */ }
