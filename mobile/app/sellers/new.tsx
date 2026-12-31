import PropertyForm from '../../src/features/properties/PropertyForm'

/** Add Seller: the seller and their first property on one screen (same as the web's /sellers/new). */
export default function NewSeller() {
  return <PropertyForm withSeller />
}
