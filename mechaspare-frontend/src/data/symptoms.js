// src/data/symptoms.js
// What cars do when something's wrong, and what it usually means.
// Used by the symptom checker and the home page.
import { AlertOctagon, AlertTriangle, CheckCircle2 } from 'lucide-react';

// `problem` matches the ids on the request page; `category` the shop filter.
export const SYMPTOMS = [
  {
    id: 'clicks', label: "Won't start, just clicks", problem: 'battery', category: 'Electrical', urgency: 'stop', price: [800, 1800],
    causes: ['Flat or weak battery', 'Loose or corroded battery terminals', 'Faulty starter motor'],
    checks: ['Do the dashboard lights look dim? That usually means the battery.', 'Look for white or green crust on the battery terminals.', 'Ask someone nearby for a jump start if you have cables.'],
  },
  {
    id: 'cranks', label: 'Engine turns over but won’t start', problem: 'nostart', category: 'Engine', urgency: 'stop', price: [1500, 4000],
    causes: ['Out of fuel or a faulty fuel pump', 'Blocked fuel filter', 'Ignition or spark plug fault'],
    checks: ['Check the fuel gauge, it can be wrong near empty.', 'Listen for a short hum from the fuel tank when you turn the key on.', "Don't keep cranking for more than 10 seconds at a time."],
  },
  {
    id: 'overheat', label: 'Overheating / temperature high', problem: 'overheat', category: 'Engine', urgency: 'stop', price: [1500, 6000],
    causes: ['Low coolant or a leak', 'Radiator fan not working', 'Stuck thermostat or failing water pump'],
    checks: ['Pull over and switch off the engine.', 'Never open the radiator cap while hot. Wait 30 minutes.', 'Look under the car for green or orange liquid.'],
  },
  {
    id: 'brakes', label: 'Brakes squeal or grind', problem: 'brakes', category: 'Brakes', urgency: 'careful', price: [1500, 5000],
    causes: ['Worn brake pads', 'Scored or warped brake discs', 'Low brake fluid'],
    checks: ['A grinding metal sound means the pads are gone. Drive slowly and only to a mechanic.', 'Check the brake fluid level under the bonnet.'],
  },
  {
    id: 'light', label: 'Engine warning light is on', problem: 'engine', category: 'Engine', urgency: 'careful', price: [1000, 3500],
    causes: ['Loose fuel cap', 'Faulty oxygen or other sensor', 'Misfire or ignition problem'],
    checks: ['Tighten the fuel cap and drive normally for a day.', 'If the light is flashing, stop driving. That means a serious misfire.'],
  },
  {
    id: 'tyre', label: 'Flat or low tyre', problem: 'tyre', category: 'Tyres', urgency: 'stop', price: [500, 1500],
    causes: ['Puncture from a nail or screw', 'Damaged valve', 'Bent rim'],
    checks: ["Don't drive on a flat. It can ruin the rim.", 'Fit the spare if you have one and it’s safe to do so.', 'Pull well off the road and switch on hazard lights.'],
  },
  {
    id: 'pulls', label: 'Steering pulls or car vibrates', problem: 'other', category: 'Suspension', urgency: 'careful', price: [1200, 4500],
    causes: ['Wheel alignment or balancing out', 'Uneven tyre pressure', 'Worn suspension parts'],
    checks: ['Check all four tyre pressures.', 'Notice if the vibration changes with speed or when braking.'],
  },
  {
    id: 'electrics', label: 'Lights, AC or windows not working', problem: 'electrical', category: 'Electrical', urgency: 'later', price: [800, 3000],
    causes: ['Blown fuse', 'Faulty relay or switch', 'Low AC gas (for AC only)'],
    checks: ['Check the fuse box. The cover usually shows which fuse is which.'],
  },
  {
    id: 'smoke', label: 'Smoke from the bonnet', problem: 'overheat', category: 'Engine', urgency: 'stop', price: [1500, 8000],
    causes: ['Coolant leaking onto the hot engine (white, sweet smell)', 'Oil leak (blue-grey, burning smell)', 'Electrical fault (sharp burning plastic smell)'],
    checks: ['Stop, switch off and get out of the car.', 'Don’t open the bonnet if you see flames. Call 1122.'],
  },
];

export const URGENCY = {
  stop: { icon: AlertOctagon, label: 'Don’t drive it', text: 'Get help where you are. Driving could cause more damage or be unsafe.' },
  careful: { icon: AlertTriangle, label: 'Drive carefully, get it checked soon', text: 'It’s usually OK to drive slowly to a mechanic, but don’t leave it.' },
  later: { icon: CheckCircle2, label: 'Safe to drive', text: 'Not urgent. Book a mechanic when it suits you.' },
};
