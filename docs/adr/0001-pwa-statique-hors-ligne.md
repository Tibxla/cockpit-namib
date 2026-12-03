# Une PWA statique hors ligne, sans serveur

L'explorateur vit dans le désert avec un réseau rare. Nous livrons donc une application web progressive statique, hors ligne d'abord, hébergée sur GitHub Pages. Le QG est une seconde vue de la même application, et non un serveur. Ce choix respecte l'esprit d'éco-conception du défi GreenSkill : pas de serveur allumé en permanence, peu d'octets transférés. Il rend aussi la démo accessible au jury sans compte. La logique métier vit dans des modules TypeScript purs, pour que le banc d'essai GreenSkill puisse la mesurer sous Node.

## Considered Options

- Une application avec un serveur Node et une base de données : un QG plus réaliste, mais un hébergement à gérer, des comptes Vercel et Netlify absents, et un coût énergétique permanent.
- Une application mobile native : contraire à l'énoncé, qui demande du web multiplateforme.
