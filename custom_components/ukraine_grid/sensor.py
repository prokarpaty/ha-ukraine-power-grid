from homeassistant.components.sensor import SensorEntity
from homeassistant.helpers.update_coordinator import CoordinatorEntity
from .provider import status

async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([GridSensor(hass.data["ukraine_grid"][entry.entry_id], entry)])

class GridSensor(CoordinatorEntity, SensorEntity):
    _attr_icon = "mdi:transmission-tower"
    def __init__(self, coordinator, entry):
        super().__init__(coordinator)
        self._attr_unique_id = entry.entry_id + "_schedule"
        self._attr_name = "Ukraine Grid " + entry.title
    @property
    def native_value(self):
        return status(self.coordinator.data)
    @property
    def extra_state_attributes(self):
        return self.coordinator.data
