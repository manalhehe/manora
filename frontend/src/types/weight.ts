export interface WeightMeasurement {
  id: number
  weightKg: number
  measuredOn: string
  note: string | null
  createdAt: string
  updatedAt: string
}

export interface WeightStats {
  count: number
  latest: WeightMeasurement | null
  previous: WeightMeasurement | null
  first: WeightMeasurement | null
  totalChangeKg: number | null
  previousChangeKg: number | null
}

export interface CreateWeightInput {
  weightKg: number
  measuredOn: string
  note?: string | null
}

export interface UpdateWeightInput {
  weightKg?: number
  measuredOn?: string
  note?: string | null
}

export interface WeightHistoryResponse {
  measurements: WeightMeasurement[]
  stats: WeightStats
}

export interface WeightLatestResponse {
  latest: WeightMeasurement | null
  stats: WeightStats
}

export interface WeightMutationResponse {
  measurement: WeightMeasurement
  stats: WeightStats
}
