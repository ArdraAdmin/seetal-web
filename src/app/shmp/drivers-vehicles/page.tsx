"use client";

import { DriversManager } from "@/components/DriversManager";
import { VehiclesManager } from "@/components/VehiclesManager";
import { PageHeader } from "@/components/ui";

export default function ShmpDriversVehiclesLandingPage() {
  return (
    <div>
      <PageHeader
        title="Drivers and vehicles"
        subtitle="SHMP drivers and vehicles. These records are separate from STL."
      />
      <div className="space-y-10">
        <DriversManager
          vehiclesHref="/shmp/vehicles"
          scope="shmp"
          embedded
        />
        <div className="border-t border-line pt-8">
          <VehiclesManager
            driversHref="/shmp/drivers"
            vehicleHref={(id) => `/shmp/vehicles/${id}`}
            scope="shmp"
            embedded
          />
        </div>
      </div>
    </div>
  );
}
