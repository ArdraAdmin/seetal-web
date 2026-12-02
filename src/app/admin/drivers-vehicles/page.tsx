"use client";

import { DriversManager } from "@/components/DriversManager";
import { VehiclesManager } from "@/components/VehiclesManager";
import { PageHeader } from "@/components/ui";

export default function DriversVehiclesLandingPage() {
  return (
    <div>
      <PageHeader
        title="Drivers and vehicles"
        subtitle="STL drivers and vehicles. SHMP keeps its own records."
      />
      <div className="space-y-10">
        <DriversManager
          vehiclesHref="/admin/vehicles"
          scope="stl"
          embedded
        />
        <div className="border-t border-line pt-8">
          <VehiclesManager
            driversHref="/admin/drivers"
            vehicleHref={(id) => `/admin/vehicles/${id}`}
            scope="stl"
            embedded
          />
        </div>
      </div>
    </div>
  );
}
