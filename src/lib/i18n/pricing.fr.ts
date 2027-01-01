// French pricing copy.
//
// PROVENANCE. The French localisation plan says the devs never write French, and
// this page has no copy sheet: content-ops has written `article-originals/fr/flow.md`
// and nothing for /pricing. This file was drafted dev-side on the operator's
// instruction (2026-09-23) so a French visitor clicking "Tarifs" does not land on
// an English page. It is NOT native-reviewed and NOT through the section 4.1
// claim check. It is nonetheless indexed as of the 2026-09-24 post-launch handoff:
// the operator took the call that a French page findable in French is worth more
// than the review it has not had yet.
//
// Every figure here is the same nominal number as the English page, which is
// correct and not a coincidence: EUR prices sit at nominal parity with USD
// (operator, 2026-09-23).
//
// The Pro-vs-Seller answer used to quote centimes per image, derived from the EUR
// prices. Those were wrong on a GBP render (21,99 £ / 1 200 = 1,8 p, not 2,1
// centimes), so handoff 2026-09-24 Change 5 dropped them. What is left is the
// ratio, which holds in every currency. Do not put per-image figures back unless
// they are computed from the rendered price.
//
// House rules from the pilot plan section 4, applied throughout: no-break space
// before : ; ? !, narrow no-break space as the thousands separator, comma
// decimals, Mo/Ko/Go rather than MB/KB/GB, "25 %" spaced, format and tier names
// left alone, and zero em dashes in any encoding.

import type { PricingStrings } from '$lib/i18n/pricing';

export const FR_PRICING: PricingStrings = {
	eyebrow: 'La boîte à outils image qui vous suit partout',
	h1Before: 'Des tarifs',
	h1Accent: 'simples',
	h1After: 'et honnêtes',
	heroSub:
		'Aucun abonnement pour commencer. Lancez-vous gratuitement, changez de forfait quand vous en avez besoin.',
	surfaces: 'Web · CLI · Extension Chrome · MCP · API',
	billingMonthly: 'Mensuel',
	billingYearly: 'Annuel',
	saveExact: (pct) => `Économisez ${pct} %`,
	mostPopular: 'Le plus choisi',
	perMonth: '/ mois',
	perYear: '/ an',
	perForever: '/ pour toujours',
	oneTime: 'paiement unique',
	or: 'Ou',
	perYearInline: (price) => `${price} / an`,
	billedAnnually: (monthly) => `${monthly} / mois, facturé annuellement`,
	everythingInSeller: 'Tout Seller, plus :',
	everythingInPro: 'Tout Pro, plus :',
	sellerFeatures: [
		'<strong>300 images</strong> par mois',
		'<strong>Effacer et recolorer</strong> des objets <span class="text-cocoa-deep/50">(bêta)</span>',
		'<strong>Boîte à outils PDF complète :</strong> compresser, extraire, découper',
		'Enregistrement direct sur <strong>Google Drive</strong> ou votre propre bucket',
		'Fichiers de <strong>75 Mo</strong>, <strong>25</strong> par lot',
		'Traitement <strong>prioritaire</strong>'
	],
	proFeatures: [
		'<strong>1 200 images</strong> par mois',
		"<strong>4 fois plus d'images</strong> pour 3 fois le prix",
		"File d'attente <strong>prioritaire absolue</strong>",
		'Assistance par e-mail prioritaire'
	],
	growthFeatures: [
		'<strong>5 000 images</strong> par mois',
		"<strong>Tous les outils PDF jusqu'à 200 pages</strong> <span class=\"text-cocoa-deep/50\">(10 ailleurs, ou 200 pour compresser ou extraire les images)</span>",
		"<strong>PDF créés à partir de 200 images</strong> <span class=\"text-cocoa-deep/50\">(via l'API, 20 au maximum ailleurs)</span>"
	],
	freeFeatures: [
		'<strong>25 images</strong> par mois',
		'<strong>Magic Flow :</strong> dites ce que vous voulez, en langage courant',
		'<strong>Tous les formats :</strong> AVIF, WebP, JPEG XL et plus',
		'Détourage du fond',
		'<strong>API, MCP et CLI</strong> inclus',
		"Fichiers de <strong>20 Mo</strong>, jusqu'à <strong>3</strong> par lot"
	],
	dayPassImages: (n) => `<strong>${n} images</strong> en 24 heures`,
	dayPassOption: (n) => `${n} images`,
	dayPassSizeLabel: 'Taille du Day Pass',
	dayPassFeatures: [
		'<strong>Effacement, recoloration et outils PDF</strong> inclus',
		'<strong>75 Mo</strong> par fichier et des lots plus grands',
		'Sans abonnement, sans inscription'
	],
	opsNote: 'Une image produite = une image décomptée, quel que soit le nombre de retouches. Une image par IA en utilise 6.',
	ctaSeller: 'Choisir Seller',
	ctaPro: 'Choisir Pro',
	ctaGrowth: 'Choisir Growth',
	ctaFree: 'Commencer gratuitement',
	ctaDayPass: (price, name) => `Obtenir le ${name} à ${price}`,
	noSignupLink: '3 images, sans inscription',
	flowHref: '/fr/flow',
	privacyLead: 'Confidentiel par conception.',
	privacyBody:
		'Vos images sont traitées en mémoire, jamais conservées, jamais utilisées pour entraîner une IA. Les fonds fondus et retouches par IA envoient la photo à Google, uniquement si vous l’autorisez.',
	privacyHref: '/privacy',
	learnMore: 'En savoir plus →',
	orNoSubscription: 'Ou, sans abonnement',
	fullComparison: 'Comparatif complet',
	tblFeature: 'Fonctionnalité',
	tblMonthlyImages: 'Images par mois',
	tblMaxFileSize: 'Taille maximale par fichier',
	tblSizeFree: '20 Mo',
	tblSizePaid: '75 Mo',
	tblHeicUpload: 'Envoi de fichiers HEIC',
	tblResizeRotateCrop: 'Redimensionner, pivoter et recadrer',
	tblBackgroundRemoval: 'Détourage du fond',
	tblUpscale: 'Agrandissement 2x',
	tblMagicFlow: 'Magic Flow (instructions en langage courant)',
	tblEraseRecolor: 'Effacer et recolorer des objets (bêta)',
	tblAiBackgrounds: 'Images, fonds et retouches par IA',
	tblMcpApi: 'Accès MCP et API',
	tblBatchUpload: 'Envoi par lot',
	tblQueue: "File d'attente",
	tblPdfTools:
		'Outils PDF <span class="text-cocoa-deep/50 text-xs">(compression, extraction des images, pages→images, découpage, fusion, images→PDF)</span>',
	tblOwnStorage:
		'Enregistrement sur votre propre stockage <span class="text-cocoa-deep/50 text-xs">(Google Drive, ou S3 / R2 / compatible S3)</span>',
	tblPerMonth: (n) => `${n.toLocaleString('fr-FR')} / mois`,
	tblFiles: (n) => `${n} fichiers`,
	tblQueueStandard: 'Standard',
	tblQueuePriority: 'Prioritaire',
	tblQueueTop: 'Prioritaire absolue',
	tblNotIncluded: 'non',
	tblPdfFree: 'compression, extraction des images (10 pages), images→PDF (3 pages)',
	tblPdfUnlimited: "✓ tous jusqu'à 200 pages",
	faqHeading: 'Questions fréquentes',
	faqSub: 'Limites, facturation, et ce qui change quand vous changez de forfait.',
	faqs: (dayPassPrice) => [
		{
			q: "Qu'est-ce qui compte pour une image ?",
			a: 'Chaque image que nous vous renvoyons est décomptée de votre quota mensuel. Compresser, convertir, redimensionner, ou toute combinaison de ces opérations sur un même fichier, compte pour une image. Demander plusieurs formats ou plusieurs tailles du même fichier renvoie plusieurs images, et chacune compte : WebP et AVIF en deux largeurs font quatre. Les envois par lot comptent une image par fichier. L’IA fait exception : une nouvelle image, un fond ou une retouche par IA en utilise 5 de plus, soit 6 pour un fichier.'
		},
		{
			q: 'Les images non utilisées sont-elles reportées ?',
			a: 'Non. Le forfait gratuit se réinitialise sur un cycle glissant de 30 jours à partir de votre première utilisation ; Seller, Pro et Growth se réinitialisent à votre date de facturation. Les images non utilisées ne sont pas reportées.'
		},
		{
			q: 'Pro vaut-il le coup par rapport à Seller ?',
			a: "Cela dépend du volume. Pro donne quatre fois plus d'images pour un peu plus de trois fois le prix, soit environ 22 % de moins par image, en mensuel comme en annuel. Pro place aussi vos fichiers en tête de la file d'attente et donne droit à une assistance par e-mail prioritaire. Si vous restez confortablement sous 300 images par mois, Seller est le meilleur choix."
		},
		{
			q: "Puis-je utiliser l'API avec le forfait gratuit ?",
			a: "Oui : tous les forfaits donnent un accès complet à MCP et à l'API. La même limite mensuelle s'applique."
		},
		{
			q: 'Comment fonctionne le Day Pass ?',
			a: `Payez ${dayPassPrice} et le pass est actif tout de suite, avec 100 envois d'images en 24 heures, des fichiers de 75 Mo et des lots plus grands. Nous vous envoyons aussi un lien par e-mail qui confirme votre adresse et vous connecte sur vos autres appareils. Pas de formulaire d'inscription, pas d'abonnement.`,
		},
		{
			q: 'Puis-je annuler à tout moment ?',
			a: "Oui. Annulez à tout moment et vous conservez l'accès jusqu'à la fin de votre période de facturation."
		}
	],
	ctaHeading: 'Commencez gratuitement, changez de forfait quand vous le dépassez',
	ctaBody:
		'25 images par mois sur le forfait gratuit, sans carte bancaire. Accès MCP, CLI et API sur tous les forfaits, y compris le gratuit.',
	ctaCreateAccount: 'Créer un compte gratuit →',
	ctaTryFree: 'Essayer 3 images, sans inscription',
	ctaContactBefore: 'Vous hésitez encore sur le forfait ? Écrivez à',
	ctaContactAfter: '.',
	metaTitle: 'Tarifs | Mochify',
	metaDescription:
		'Des tarifs simples : 3 images gratuites sans inscription, 25 par mois avec un compte gratuit, Seller, Pro et Growth de 300 à 5 000 images, ou un Day Pass.',
	schemaUrl: 'https://mochify.app/fr/pricing',
	schemaDescription:
		'Des tarifs simples. 3 images gratuites sans inscription, ou 25 par mois avec un compte gratuit. Seller pour 300 images, Pro pour 1 200, Growth pour 5 000 images par mois.',
	schemaOffers: [
		{
			plan: null,
			name: 'Free',
			description: () =>
				"3 images gratuites sans compte. Créez un compte gratuit pour 25 images par mois. Tous les formats, redimensionnement, rotation, recadrage, détourage du fond, accès MCP et API inclus. File d'attente standard."
		},
		{
			plan: 'sellerMonthly',
			name: 'Seller mensuel',
			unitCode: 'MON',
			description: () =>
				"300 images par mois. Tous les formats, redimensionnement, rotation, recadrage, détourage du fond, accès MCP et API inclus. Jusqu'à 75 Mo par fichier. File d'attente prioritaire."
		},
		{
			plan: 'proMonthly',
			name: 'Pro mensuel',
			unitCode: 'MON',
			description: () =>
				"1 200 images par mois. Tous les formats, redimensionnement, rotation, recadrage, détourage du fond, accès MCP et API inclus. Jusqu'à 75 Mo par fichier. File d'attente prioritaire absolue."
		},
		{
			plan: 'growthMonthly',
			name: 'Growth mensuel',
			unitCode: 'MON',
			description: () =>
				"5 000 images par mois. Tout Pro, plus les PDF jusqu'à 200 pages. Enregistrement des résultats sur votre propre bucket ou sur Google Drive. File d'attente prioritaire absolue."
		},
		{
			plan: 'sellerYearly',
			name: 'Seller annuel',
			unitCode: 'ANN',
			description: (price) =>
				`300 images par mois, facturées ${price('sellerYearly')} par an. Détourage du fond inclus. Jusqu'à 75 Mo par fichier. File d'attente prioritaire.`
		},
		{
			plan: 'proYearly',
			name: 'Pro annuel',
			unitCode: 'ANN',
			description: (price) =>
				`1 200 images par mois, facturées ${price('proYearly')} par an. Détourage du fond inclus. Jusqu'à 75 Mo par fichier. File d'attente prioritaire absolue.`
		},
		{
			plan: 'growthYearly',
			name: 'Growth annuel',
			unitCode: 'ANN',
			description: (price) =>
				`5 000 images par mois, facturées ${price('growthYearly')} par an. PDF jusqu'à 200 pages. File d'attente prioritaire absolue.`
		},
		{
			plan: 'dayPass',
			name: 'Day Pass',
			description: () =>
				"Pass de 24 heures, paiement unique. Jusqu'à 100 envois d'images, des fichiers jusqu'à 75 Mo, des lots plus grands. Sans abonnement ni inscription, actif dès le paiement."
		}
	]
};
